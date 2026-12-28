import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, anonymous, balance, emptyQueue, makeVideo, newUser, upload, type Db, type TestUser } from "./helpers.ts";

const TABLES = [
  "profiles", "projects", "source_videos", "transcripts", "transcript_segments", "clips", "subtitles",
  "processing_jobs", "exports", "credit_balances", "credit_transactions", "subscriptions",
] as const;

let alice: TestUser;
let bob: TestUser;
let project: { project_id: string; storage_path: string };
let clip: string;
let job: string;

async function claim(type: "probe" | "transcribe" | "suggest" | "render", worker = "w1", lease = 60) {
  const { data } = await admin.rpc("claim_job", { p_worker: worker, p_types: [type], p_lease_seconds: lease }).throwOnError();
  return data[0];
}

/** Drives Alice's project to "ready" through the same functions the worker uses. */
async function process(projectId: string) {
  const probe = (await claim("probe"))!;
  expect(probe.project_id).toBe(projectId);
  await admin.rpc("complete_probe", {
    p_job: probe.id, p_worker: "w1", p_duration_ms: 77_000, p_width: 640, p_height: 360, p_fps: 25,
    p_video_codec: "h264", p_audio_codec: "aac",
  }).throwOnError();
  const transcribe = (await claim("transcribe"))!;
  await admin.rpc("complete_transcribe", {
    p_job: transcribe.id, p_worker: "w1", p_provider: "test", p_model: "test", p_language: "en",
    p_segments: [{ startMs: 0, endMs: 9000, text: "Hello there.", words: [] }],
  }).throwOnError();
  const suggest = (await claim("suggest"))!;
  await admin.rpc("complete_suggest", {
    p_job: suggest.id, p_worker: "w1", p_suggested_by: "test",
    p_clips: [{ startMs: 0, endMs: 9000, title: "Hello", hook: "", description: "", hashtags: ["#a"], rationale: "",
      cues: [{ startMs: 0, endMs: 900, text: "Hello there." }] }],
  }).throwOnError();
}

const requestExport = (db: Db, clipId: string, request: string = randomUUID()) =>
  db.rpc("request_export", { p_clip: clipId, p_request_id: request, p_layout: "crop", p_crop_x: 0.5, p_caption_style: "bold" });

beforeAll(async () => {
  await emptyQueue();
  [alice, bob] = await Promise.all([newUser(), newUser()]);
  project = await upload(alice, makeVideo("short.mp4", { seconds: 3 }));
  await process(project.project_id);
  clip = (await alice.db.from("clips").select("id").single()).data!.id;
  await requestExport(alice.db, clip).throwOnError();
  job = (await claim("render"))!.id;
});

describe("data isolation", () => {
  it.each(TABLES)("%s: the owner sees rows, others see none", async (table) => {
    if (table !== "subscriptions") {
      expect((await alice.db.from(table).select("*")).data!.length).toBeGreaterThan(0);
    }
    const mine = table === "profiles" ? "id" : "user_id";
    const other = await bob.db.from(table as "projects").select("*").eq(mine as "id", alice.id);
    expect(other.data).toEqual([]);
    expect((await anonymous().from(table).select("*")).error).not.toBeNull();
  });

  it.each(TABLES)("%s: signed-in users can't write directly, even to their own rows", async (table) => {
    const mine = table === "profiles" ? "id" : "user_id";
    const t = alice.db.from(table as "projects");
    const row = { [mine]: alice.id } as { user_id: string; title: string };
    const attempts = [t.insert(row), t.update(row).eq(mine as "id", alice.id), t.delete().eq(mine as "id", alice.id)];
    // 42501 is "permission denied", which comes before any check on the values.
    for (const { error } of await Promise.all(attempts)) expect(error?.code).toBe("42501");
  });

  it("another user can't act on a project or clip", async () => {
    const calls = [
      bob.db.rpc("finalize_upload", { p_project: project.project_id }),
      bob.db.rpc("retry_project", { p_project: project.project_id }),
      bob.db.rpc("update_clip", { p_clip: clip, p_start_ms: 0, p_end_ms: 5000, p_title: "x", p_hook: "", p_description: "", p_hashtags: [], p_cues: [] }),
      bob.db.rpc("delete_project", { p_project: project.project_id }),
      requestExport(bob.db, clip),
    ];
    for (const { error } of await Promise.all(calls)) expect(error?.message).toBe("not_found");
  });

  it("users can't call worker or credit functions", async () => {
    const calls = [
      alice.db.rpc("claim_job", { p_worker: "x", p_types: ["probe"], p_lease_seconds: 60 }),
      alice.db.rpc("fail_job", { p_job: job, p_worker: "w1", p_code: "x", p_message: "x", p_retryable: false }),
      alice.db.rpc("apply_credits", { p_user: alice.id, p_kind: "grant", p_amount: 999, p_reason: "x", p_job: job, p_key: "x" }),
      alice.db.rpc("enqueue_job", { p_project: project.project_id, p_user: alice.id, p_type: "probe", p_key: "x" }),
      alice.db.rpc("refund_job", { p_user: alice.id, p_job: job }),
      anonymous().rpc("create_project", { p_title: "x", p_filename: "x", p_mime: "video/mp4", p_size: 1 }),
    ];
    for (const { error } of await Promise.all(calls)) expect(error?.code).toBe("42501");
  });
});

describe("private storage", () => {
  const file = new Uint8Array([1, 2, 3]);

  it("only the owner can read a source video", async () => {
    const path = project.storage_path;
    expect((await alice.db.storage.from("sources").createSignedUrl(path, 60)).error).toBeNull();
    expect((await bob.db.storage.from("sources").createSignedUrl(path, 60)).error).not.toBeNull();
    expect((await bob.db.storage.from("sources").download(path)).error).not.toBeNull();
    expect((await bob.db.storage.from("sources").list(alice.id)).data).toEqual([]);
    const open = await fetch(bob.db.storage.from("sources").getPublicUrl(path).data.publicUrl);
    expect(open.ok).toBe(false);
  });

  it("uploads only work at a reserved path, once", async () => {
    const put = (db: Db, bucket: string, path: string) => db.storage.from(bucket).upload(path, file, { contentType: "video/mp4" });
    expect((await put(alice.db, "sources", `${alice.id}/anything.mp4`)).error).not.toBeNull();
    expect((await put(alice.db, "exports", `${alice.id}/fake.mp4`)).error).not.toBeNull();
    const reserved = (await bob.db.rpc("create_project", { p_title: "b", p_filename: "b.mp4", p_mime: "video/mp4", p_size: 3 }).single()).data!;
    expect((await put(alice.db, "sources", reserved.storage_path)).error).not.toBeNull();
    expect((await put(bob.db, "sources", reserved.storage_path)).error).toBeNull();
    expect((await put(bob.db, "sources", reserved.storage_path)).error).not.toBeNull();
    expect((await alice.db.storage.from("sources").update(project.storage_path, file, { contentType: "video/mp4" })).error).not.toBeNull();
    await bob.db.storage.from("sources").remove([project.storage_path]);
    expect((await alice.db.storage.from("sources").createSignedUrl(project.storage_path, 60)).error).toBeNull();
  });

  it("processing doesn't start until the whole file has arrived", async () => {
    const p = (await bob.db.rpc("create_project", { p_title: "b", p_filename: "b.mp4", p_mime: "video/mp4", p_size: 99 }).single()).data!;
    expect((await bob.db.rpc("finalize_upload", { p_project: p.project_id })).error?.message).toBe("upload_incomplete");
    await bob.db.storage.from("sources").upload(p.storage_path, file, { contentType: "video/mp4" });
    expect((await bob.db.rpc("finalize_upload", { p_project: p.project_id })).error?.message).toBe("upload_incomplete");
  });

  it("rejects unsupported types and sizes", async () => {
    const make = (mime: string, size: number) => bob.db.rpc("create_project", { p_title: "b", p_filename: "b", p_mime: mime, p_size: size });
    expect((await make("text/html", 10)).error).not.toBeNull();
    expect((await make("video/mp4", 3 * 1024 ** 3)).error).not.toBeNull();
    expect((await make("video/mp4", 0)).error).not.toBeNull();
  });
});

describe("credits and jobs", () => {
  it("charges by measured length, and once per export request", async () => {
    // 60 welcome credits - 2 for 77 seconds of video - 1 for the render in beforeAll.
    expect(await balance(alice)).toBe(57);
    expect((await requestExport(alice.db, clip)).error?.message).toBe("already_rendering");
    expect(await balance(alice)).toBe(57);
  });

  it("refunds a failed render and lets the user pay for a new one, once per request id", async () => {
    await admin.rpc("fail_job", { p_job: job, p_worker: "w1", p_code: "x", p_message: "x", p_retryable: false }).throwOnError();
    expect(await balance(alice)).toBe(58);
    const request = randomUUID();
    const results = await Promise.all([1, 2, 3].map(() => requestExport(alice.db, clip, request)));
    expect(new Set(results.map((r) => r.data)).size).toBe(1);
    expect(await balance(alice)).toBe(57);
  });

  it("blocks new work without credits, and a balance can't go negative", async () => {
    const user = await newUser();
    await admin.from("credit_balances").update({ balance: 0 }).eq("user_id", user.id).throwOnError();
    const { error } = await user.db.rpc("create_project", { p_title: "x", p_filename: "x", p_mime: "video/mp4", p_size: 1 });
    expect(error?.message).toBe("insufficient_credits");
    expect((await admin.from("credit_balances").update({ balance: -1 }).eq("user_id", user.id)).error).not.toBeNull();
  });

  it("the ledger can't be rewritten, even by the server", async () => {
    expect((await admin.from("credit_transactions").update({ amount: 1000 }).eq("user_id", alice.id)).error?.code).toBe("42501");
    expect((await admin.from("credit_transactions").delete().eq("user_id", alice.id)).error?.code).toBe("42501");
  });

  it("only one worker gets a job, and a stale worker can't finish it", async () => {
    const claims = await Promise.all(["a", "b", "c"].map((w) => claim("render", w, 1)));
    const winners = claims.filter(Boolean);
    expect(winners).toHaveLength(1);
    const { id, locked_by } = winners[0]!;
    await new Promise((r) => setTimeout(r, 1200));
    expect((await claim("render", "rescuer"))?.id).toBe(id);
    const beat = await admin.rpc("heartbeat_job", { p_job: id, p_worker: locked_by!, p_stage: "x", p_progress: 1, p_lease_seconds: 60 });
    expect(beat.data).toBe(false);
    const done = { p_job: id, p_path: "none.mp4", p_subtitle_path: "", p_width: 1080, p_height: 1920, p_duration_ms: 9000, p_size_bytes: 5 };
    expect((await admin.rpc("complete_render", { ...done, p_worker: locked_by! })).error?.message).toBe("lease_lost");
    // The rightful worker still can't claim success without a stored file.
    expect((await admin.rpc("complete_render", { ...done, p_worker: "rescuer" })).error?.message).toBe("output_missing");
    expect((await alice.db.from("exports").select("status").eq("job_id", id).single()).data!.status).toBe("rendering");
  });

  it("gives up after the last attempt and refunds", async () => {
    const { data } = await alice.db.from("processing_jobs").select("id").eq("type", "render").eq("status", "running").single();
    const before = await balance(alice);
    await admin.from("processing_jobs").update({ attempts: 3, lease_expires_at: new Date(0).toISOString() }).eq("id", data!.id).throwOnError();
    expect(await claim("render")).toBeUndefined();
    const { data: after } = await alice.db.from("processing_jobs").select("status, error_code").eq("id", data!.id).single();
    expect(after).toEqual({ status: "failed", error_code: "worker_lost" });
    expect(await balance(alice)).toBe(before + 1);
  });

  it("rejects clip times outside the video", async () => {
    const save = (start: number, end: number) => alice.db.rpc("update_clip", {
      p_clip: clip, p_start_ms: start, p_end_ms: end, p_title: "x", p_hook: "", p_description: "", p_hashtags: [], p_cues: [],
    });
    expect((await save(70_000, 77_001)).error?.message).toBe("clip_out_of_range");
    expect((await save(5000, 5500)).error).not.toBeNull();
    expect((await save(-1, 5000)).error).not.toBeNull();
    expect((await save(5000, 20_000)).error).toBeNull();
  });
});
