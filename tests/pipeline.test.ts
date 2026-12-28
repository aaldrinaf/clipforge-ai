import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../worker/src/config.ts";
import { probe } from "../worker/src/ffmpeg.ts";
import { OpenAIProvider } from "../worker/src/providers/openai.ts";
import { createServices } from "../worker/src/services.ts";
import { Worker } from "../worker/src/worker.ts";
import { admin, balance, emptyQueue, makeVideo, newUser, supabase, upload, type TestUser } from "./helpers.ts";

const dir = mkdtempSync(join(tmpdir(), "clipforge-pipeline-"));
const services = createServices(loadConfig({
  SUPABASE_URL: supabase.url, SUPABASE_SERVICE_ROLE_KEY: supabase.serviceKey, WORKER_DIR: dir,
  TRANSCRIPTION_MODEL_DIR: process.env.TRANSCRIPTION_MODEL_DIR,
}));
const makeWorker = (overrides: Partial<typeof services> = {}) =>
  new Worker({ ...services, ...overrides }, { id: randomUUID(), dir: join(dir, "jobs"), leaseSeconds: 30, pollMs: 100 });

async function drain(worker: Worker) {
  while (await worker.runOne());
}
const makeRetriesDue = () =>
  admin.from("processing_jobs").update({ run_after: new Date(0).toISOString() }).eq("status", "queued").throwOnError();

/** Average colour of one output frame region as [r, g, b]. */
function color(path: string, seconds: number, region: string): number[] {
  return [...execFileSync("ffmpeg", ["-v", "error", "-ss", String(seconds), "-i", path, "-frames:v", "1",
    "-vf", `crop=${region},scale=1:1:flags=area,format=rgb24`, "-f", "rawvideo", "-"])];
}

let user: TestUser;
beforeAll(async () => {
  if (!services.transcription.isInstalled()) throw new Error("Run first: npm run setup:transcription");
  await emptyQueue();
  user = await newUser();
});

describe("upload to download, with real speech recognition and FFmpeg", () => {
  let projectId: string;

  it("transcribes the video and suggests clips", async () => {
    projectId = (await upload(user, makeVideo("full.mp4"))).project_id;
    await drain(makeWorker());

    const { data: project } = await user.db.from("projects").select("status").eq("id", projectId).single();
    expect(project!.status).toBe("ready");
    const { data: source } = await user.db.from("source_videos").select("*").eq("project_id", projectId).single();
    expect(source).toMatchObject({ width: 640, height: 360, video_codec: "h264", audio_codec: "aac" });
    expect(source!.duration_ms).toBeGreaterThan(76_000);

    const { data: transcript } = await user.db.from("transcripts").select("*, transcript_segments(*)").eq("project_id", projectId).single();
    expect(transcript!.full_text).toContain("I almost quit");
    expect(transcript!.full_text).toContain("people forgive bad video");
    for (const s of transcript!.transcript_segments) expect(s.end_ms).toBeLessThanOrEqual(source!.duration_ms!);

    const { data: clips } = await user.db.from("clips").select("*, subtitles(cues)").eq("project_id", projectId);
    expect(clips!.length).toBeGreaterThan(0);
    for (const c of clips!) {
      expect(c.suggested_by).toBe("rules");
      expect(transcript!.full_text).toContain(c.hook);
      expect(c.end_ms).toBeLessThanOrEqual(source!.duration_ms!);
    }
    expect(await balance(user)).toBe(58);
  });

  it("renders a real 1080x1920 MP4 the owner can download", async () => {
    const { data: clip } = await user.db.from("clips").select("id").eq("project_id", projectId).order("idx").limit(1).single();
    await user.db.rpc("update_clip", {
      p_clip: clip!.id, p_start_ms: 10_000, p_end_ms: 16_000, p_title: "T", p_hook: "", p_description: "", p_hashtags: [],
      p_cues: [{ startMs: 10_000, endMs: 13_000, text: "{\\an5}Hello world" }],
    }).throwOnError();
    await user.db.rpc("request_export", {
      p_clip: clip!.id, p_request_id: randomUUID(), p_layout: "crop", p_crop_x: 0.5, p_caption_style: "bold",
    }).throwOnError();
    await drain(makeWorker());

    const { data: row } = await user.db.from("exports").select("*").eq("clip_id", clip!.id).single();
    expect(row).toMatchObject({ status: "completed", width: 1080, height: 1920 });
    const { data: file } = await user.db.storage.from("exports").download(row!.storage_path!);
    expect(file!.size).toBe(row!.size_bytes);
    const path = join(dir, "downloaded.mp4");
    writeFileSync(path, Buffer.from(await file!.arrayBuffer()));
    const info = await probe(path);
    expect(info).toMatchObject({ width: 1080, height: 1920, videoCodec: "h264", audioCodec: "aac" });
    expect(Math.abs(info.durationMs - 6000)).toBeLessThan(200);

    // Center crop keeps the orange middle and drops the red and blue sides.
    const [r, g, b] = color(path, 5, "200:200:440:200") as [number, number, number];
    expect(r).toBeGreaterThan(220);
    expect(g).toBeGreaterThan(130);
    expect(b).toBeLessThan(40);
    // Captions are visible while the caption lasts, and gone afterwards.
    const captionArea = "900:200:90:1330";
    expect(color(path, 1, captionArea)[2]).toBeGreaterThan(color(path, 5, captionArea)[2]! + 20);

    const { data: srt } = await user.db.storage.from("exports").download(row!.subtitle_path!);
    expect(await srt!.text()).toContain("00:00:00,000 --> 00:00:03,000");
    const other = await newUser();
    expect((await other.db.storage.from("exports").download(row!.storage_path!)).error).not.toBeNull();
    expect(await balance(user)).toBe(57);
  });

  it.each([["crop", 0, "red"], ["crop", 1, "blue"], ["fit", 0.5, "red"]] as const)("layout %s at %s", async (layout, cropX, expected) => {
    const { data: clip } = await user.db.from("clips").select("id").eq("project_id", projectId).order("idx").limit(1).single();
    const { data: exportId } = await user.db.rpc("request_export", {
      p_clip: clip!.id, p_request_id: randomUUID(), p_layout: layout, p_crop_x: cropX, p_caption_style: "none",
    }).throwOnError();
    await drain(makeWorker());
    const { data: row } = await user.db.from("exports").select("storage_path").eq("id", exportId).single();
    const { data: file } = await user.db.storage.from("exports").download(row!.storage_path!);
    const path = join(dir, `${exportId}.mp4`);
    writeFileSync(path, Buffer.from(await file!.arrayBuffer()));
    const [r, , b] = color(path, 2, "60:60:30:930") as [number, number, number];
    if (expected === "red") expect(r).toBeGreaterThan(b + 100);
    else expect(b).toBeGreaterThan(r + 100);
  });
});

describe("deleting a project", () => {
  it("stops a running render and leaves no files behind", async () => {
    const u = await newUser();
    const { project_id } = await upload(u, makeVideo("full.mp4"));
    await drain(makeWorker());
    const { data: clip } = await u.db.from("clips").select("id").limit(1).single();
    await u.db.rpc("request_export", {
      p_clip: clip!.id, p_request_id: randomUUID(), p_layout: "crop", p_crop_x: 0.5, p_caption_style: "bold",
    }).throwOnError();
    const rendering = makeWorker().runOne();
    await new Promise((r) => setTimeout(r, 800));
    await u.db.rpc("delete_project", { p_project: project_id }).throwOnError();
    await rendering;
    expect((await admin.storage.from("exports").list(`${u.id}/${project_id}`)).data).toEqual([]);
    expect((await admin.from("exports").select("id").eq("user_id", u.id)).data).toEqual([]);
  });
});

describe("honest failures", () => {
  async function failureOf(path: string) {
    const u = await newUser();
    const { project_id } = await upload(u, path);
    await drain(makeWorker());
    const { data: project } = await u.db.from("projects").select("status").eq("id", project_id).single();
    const { data: job } = await u.db.from("processing_jobs").select("error_code").eq("project_id", project_id).eq("status", "failed").single();
    return { status: project!.status, code: job!.error_code, balance: await balance(u), user: u, project: project_id };
  }

  it("a file that isn't a video", async () => {
    const path = join(dir, "fake.mp4");
    writeFileSync(path, "this is not a video");
    expect(await failureOf(path)).toMatchObject({ status: "failed", code: "unreadable_video", balance: 60 });
  });

  it("a playlist disguised as a video can't make FFmpeg read other files", async () => {
    const path = join(dir, "playlist.mp4");
    writeFileSync(path, `#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:10,\nfile://${makeVideo("full.mp4")}\n#EXT-X-ENDLIST\n`);
    expect(await failureOf(path)).toMatchObject({ status: "failed", code: "unreadable_video" });
  });

  it("a video without sound", async () => {
    expect(await failureOf(makeVideo("silent.mp4", { audio: false, seconds: 5 }))).toMatchObject({ status: "failed", code: "no_audio", balance: 60 });
  });

  it("a video without speech is refunded, and retrying charges again only once", async () => {
    const path = makeVideo("tone.mp4", { audio: false, seconds: 5, extra: ["-f", "mp4"] });
    const withTone = join(dir, "with-tone.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", path, "-f", "lavfi", "-i", "anullsrc=r=48000", "-shortest", "-c:v", "copy", withTone]);
    const failed = await failureOf(withTone);
    expect(failed).toMatchObject({ status: "failed", code: "no_speech", balance: 60 });
    expect((await failed.user.db.rpc("retry_project", { p_project: failed.project })).error?.message).toBe("rate_limited");
    await admin.from("processing_jobs").update({ finished_at: new Date(0).toISOString() }).eq("project_id", failed.project).eq("status", "failed");
    await failed.user.db.rpc("retry_project", { p_project: failed.project }).throwOnError();
    expect(await balance(failed.user)).toBe(59);
    await drain(makeWorker());
    expect(await balance(failed.user)).toBe(60);
  });

  it("portrait phone video keeps its orientation", async () => {
    const path = join(dir, "rotated.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-display_rotation", "90", "-i", makeVideo("silent.mp4", { audio: false, seconds: 5 }), "-c", "copy", path]);
    expect(await probe(path)).toMatchObject({ width: 360, height: 640 });
  });
});

describe("AI suggestions through the OpenAI adapter (against a stand-in server)", () => {
  let server: Server;
  let reply: { status: number; clips?: unknown };
  let lastRequest: Record<string, unknown> = {};

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c)).on("end", () => {
        lastRequest = JSON.parse(body);
        res.writeHead(reply.status, { "content-type": "application/json" });
        res.end(JSON.stringify(reply.status === 200
          ? { id: "r", object: "response", status: "completed", output: [{ type: "message", role: "assistant", status: "completed",
              content: [{ type: "output_text", text: JSON.stringify({ clips: reply.clips }), annotations: [] }] }] }
          : { error: { message: "nope" } }));
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  });
  afterAll(() => server.close());

  const provider = () => new OpenAIProvider({
    apiKey: "test", model: "test-model", baseURL: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`,
  });
  const clip = { startLine: 3, endLine: 7, quote: "Nobody was watching", title: "I almost quit", hook: "h", description: "d", hashtags: ["#a"], rationale: "r" };

  async function run(attempts: number) {
    const u = await newUser();
    const { project_id } = await upload(u, makeVideo("full.mp4"));
    const worker = makeWorker({ languageModel: provider() });
    for (let i = 0; i < attempts; i++) {
      await drain(worker);
      await makeRetriesDue();
    }
    const { data: project } = await u.db.from("projects").select("status, clips(title, suggested_by, start_ms, end_ms)").eq("id", project_id).single();
    const { data: job } = await u.db.from("processing_jobs").select("status, attempts, error_code").eq("project_id", project_id).eq("type", "suggest").single();
    return { project: project!, job: job! };
  }

  it("saves only clips that match the transcript", async () => {
    reply = { status: 200, clips: [{ ...clip, quote: "I earned a million dollars" }, { ...clip, endLine: 5000 }, clip] };
    const { project } = await run(1);
    expect(project.status).toBe("ready");
    expect(project.clips).toHaveLength(1);
    expect(project.clips[0]).toMatchObject({ title: "I almost quit", suggested_by: "openai:test-model" });
    expect(lastRequest).toMatchObject({ model: "test-model", store: false });
    expect(JSON.stringify(lastRequest)).toContain("json_schema");
  });

  it("retries, then fails openly when every suggestion is invented", async () => {
    reply = { status: 200, clips: [{ ...clip, quote: "never said" }] };
    const { project, job } = await run(3);
    expect(project).toMatchObject({ status: "failed", clips: [] });
    expect(job).toEqual({ status: "failed", attempts: 3, error_code: "no_valid_suggestions" });
  });

  it("doesn't retry a rejected key", async () => {
    reply = { status: 401 };
    expect((await run(1)).job).toEqual({ status: "failed", attempts: 1, error_code: "ai_rejected" });
  });
});
