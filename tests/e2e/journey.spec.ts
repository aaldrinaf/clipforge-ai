import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { probe } from "../../worker/src/ffmpeg.ts";
import { makeVideo } from "../helpers.ts";

const shots = process.env.SCREENSHOTS;
const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
};

async function signUp(page: Page) {
  const email = `${randomUUID()}@example.com`;
  const password = randomUUID();
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Start with a long video" })).toBeVisible();
  return { email, password };
}

test("sign up, upload, edit, render, download, delete", async ({ page, browser }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));

  await signUp(page);
  await shot(page, "dashboard-empty");
  await page.getByRole("link", { name: "Upload a video" }).click();
  await page.getByLabel("Video file").setInputFiles(process.env.E2E_VIDEO ?? makeVideo("full.mp4"));
  await expect(page.getByText("Analyzing this video uses about 2 credits. You have 60.")).toBeVisible();
  await page.getByLabel("Project title").fill("Creator podcast");
  await shot(page, "upload");
  await page.getByRole("button", { name: "Upload and find clips" }).click();

  await expect(page.getByRole("heading", { name: "Creator podcast" })).toBeVisible();
  await shot(page, "processing");
  await expect(page.getByRole("heading", { name: "Suggested clips" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("not AI")).toBeVisible();
  await expect(page.getByText("I almost quit").first()).toBeVisible();
  await expect(page.getByText("58 credits")).toBeVisible();
  const projectUrl = page.url();
  // Clip previews show a real frame of the uploaded video.
  await expect.poll(() => page.locator("video").first().evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(2);
  await shot(page, "project");

  await page.getByRole("link", { name: "Edit and render" }).first().click();
  await expect(page.getByRole("heading", { name: "Edit clip" })).toBeVisible();
  await expect(page.getByLabel("Start", { exact: true })).toHaveValue(/^\d:\d\d\.\d$/);

  // Invalid ranges are refused and the old value stays.
  const start = page.getByLabel("Start", { exact: true });
  const end = page.getByLabel("End", { exact: true });
  await start.fill("0:10");
  await start.press("Enter");
  await end.fill("0:10.5");
  await end.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "seconds long" })).toBeVisible();
  await end.fill("0:18");
  await end.press("Enter");
  await expect(page.getByText("8.0s")).toBeVisible();

  const caption = page.getByRole("textbox", { name: /^Caption at/ }).first();
  await caption.fill("Edited caption here");
  await page.getByText("Word highlight").click();
  await page.getByRole("button", { name: "Play clip" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Pause" }).click();
  await shot(page, "editor");

  await page.getByRole("button", { name: "Render MP4 (1 credit)" }).click();
  await expect(page.getByRole("button", { name: "Rendering…" })).toBeDisabled();
  await expect(page.getByRole("link", { name: "Download MP4" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("57 credits")).toBeVisible();
  await expect.poll(() => page.getByLabel("Rendered clip").evaluate((v: HTMLVideoElement) => v.videoHeight)).toBe(1920);
  await shot(page, "rendered");

  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download MP4" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/\.mp4$/);
  const file = await download.path();
  if (shots) await download.saveAs(`${shots}/clip.mp4`);
  const info = await probe(file);
  expect(info).toMatchObject({ width: 1080, height: 1920, videoCodec: "h264" });
  expect(Math.abs(info.durationMs - 8000)).toBeLessThan(200);

  // The edit survives a reload.
  await page.reload();
  await expect(page.getByRole("textbox", { name: /^Caption at/ }).first()).toHaveValue("Edited caption here");

  // Another account can't open the project, the clip or the file.
  const exportUrl = await page.getByRole("link", { name: "Download MP4" }).getAttribute("href");
  const clipUrl = page.url();
  const stranger = await (await browser.newContext()).newPage();
  await signUp(stranger);
  for (const url of [projectUrl, clipUrl]) {
    await stranger.goto(url);
    await expect(stranger.getByRole("heading", { name: "We can't find that page" })).toBeVisible();
  }
  expect((await stranger.request.get(exportUrl!, { maxRedirects: 0 })).status()).toBe(404);

  await page.goto(projectUrl);
  await page.getByRole("button", { name: "Delete project" }).click();
  await page.getByRole("button", { name: "Delete for good" }).click();
  await expect(page.getByRole("heading", { name: "Start with a long video" })).toBeVisible();
  expect(problems).toEqual([]);
});

test("login, logout and protected pages", async ({ page }) => {
  await page.goto("/dashboard/new");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard%2Fnew/);
  const { email, password } = await signUp(page);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();

  await page.goto("/login?next=https://example.com");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("wrong password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("The email or password is wrong.")).toBeVisible();
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL("http://localhost:3000/dashboard");
});

test("password reset by email", async ({ page }) => {
  const { email } = await signUp(page);
  await page.getByRole("button", { name: "Log out" }).click();
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("a reset link is on its way")).toBeVisible();

  // The local Supabase catches outgoing email in Mailpit.
  const mail = "http://127.0.0.1:54324/api/v1";
  let id = "";
  await expect.poll(async () => {
    const response = await fetch(`${mail}/search?query=${encodeURIComponent(`to:${email}`)}`);
    const found = (await response.json()) as { messages?: { ID: string }[] };
    return (id = found.messages?.[0]?.ID ?? "");
  }).not.toBe("");
  const { HTML } = (await (await fetch(`${mail}/message/${id}`)).json()) as { HTML: string };
  await page.goto(/href="([^"]+)"/.exec(HTML)![1]!.replaceAll("&amp;", "&"));
  await page.getByLabel("Password").fill("a brand new password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("the landing page and forms fit a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["/", "/login", "/signup"]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
});
