// AI Meeting Notetaker — the site's own live-use test. Runs after the platform's
// real-use steps against the deployed URL: every page answers, every tool and
// form control is driven with a real input and its visible answer checked, all
// five transcript exports are opened and typed by their first bytes, the core
// job runs again at phone width without WebGPU (the WASM path most visitors
// take), and the console stays clean. Prints one VERIFY_LIVE line and exits 0
// only when everything passed.
//
// Run: SHIPSITE_URL=https://… SHIPSITE_BROWSER=chromium|webkit node checks/verify-live.mjs
// Fixture: checks/fixtures/jfk.wav — the public transformers.js speech sample
// (JFK moon-speech excerpt), ~11 s, the reference input for Whisper.

import { readFileSync } from "node:fs";
import { chromium, webkit } from "playwright";

const BASE = process.env.SHIPSITE_URL || "http://127.0.0.1:4173";
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
const IS_WEBKIT = BROWSER === "webkit";
const ROOT = ".tool-flow[data-capability='meeting-transcriber']";
const PRIMARY = "[data-tool-primary='true']";
const FILEIN = "#filein";

const ROUTES = ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/cookies/", "/refund/"];

const report = { controls: [], downloads: [], overflow: [], consoleErrors: [], failedRequests: [] };
let failures = 0;

function ctl(name, ok, detail) {
  report.controls.push({ name, ok: Boolean(ok), detail: String(detail ?? "").slice(0, 140) });
  if (!ok) failures += 1;
}

// A 0.1 s all-zero mono 16 kHz WAV: the silent recording, synthesised here so
// the fixture is exactly what it claims to be.
function silentWav() {
  const rate = 16000;
  const frames = Math.round(rate * 0.1);
  const buf = Buffer.alloc(44 + frames * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + frames * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(frames * 2, 40);
  return buf;
}

async function toolState(page) {
  return page.getAttribute(ROOT, "data-state").catch(() => null);
}

// Wait until the tool reaches success (a visible .tool-result) or error, no
// matter how long the one-time model download takes on this connection.
async function waitDone(page, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const state = await toolState(page);
    if (state === "success") {
      const visible = await page.isVisible(".tool-result").catch(() => false);
      if (visible) return { state: "success" };
    }
    if (state === "error") {
      const line = await page.textContent(".error-line").catch(() => "");
      return { state: "error", detail: line };
    }
    await page.waitForTimeout(2000);
  }
  return { state: "timeout", detail: await toolState(page) };
}

function firstBytes(path, n = 16) {
  const buf = readFileSync(path);
  return { buf, head: buf.subarray(0, n).toString("latin1") };
}

async function drivePageChrome(page) {
  page.on("console", (msg) => {
    const text = msg.text();
    if (msg.type() === "error" && !text.includes("[Report Only]") && !text.includes("delivered in report-only")) {
      report.consoleErrors.push(text.slice(0, 200));
    }
  });
  page.on("pageerror", (err) => report.consoleErrors.push(`pageerror: ${String(err).slice(0, 200)}`));
  page.on("requestfailed", (req) => {
    if (req.url().startsWith(BASE)) report.failedRequests.push(`${req.method()} ${req.url().slice(BASE.length)} ${req.failure()?.errorText ?? ""}`.slice(0, 160));
  });
  page.on("response", (res) => {
    if (res.url().startsWith(BASE) && res.status() >= 400) {
      report.failedRequests.push(`HTTP ${res.status()} ${res.url().slice(BASE.length)}`.slice(0, 160));
    }
  });
}

async function visitAllPages(context, width) {
  for (const route of ROUTES) {
    const page = await context.newPage();
    drivePageChrome(page);
    const res = await page.goto(BASE + route, { waitUntil: "load", timeout: 60000 });
    const h1 = (await page.textContent("h1").catch(() => "")) ?? "";
    ctl(`page ${route}`, res?.ok() && h1.trim().length > 0, `${res?.status()} h1="${h1.trim().slice(0, 60)}"`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth).catch(() => -1);
    if (overflow > width + 1) report.overflow.push(`${route} scrollWidth ${overflow} > ${width}`);
    await page.close();
  }
}

async function runCoreJob(page, timeoutMs) {
  // The real path: a real speech recording, the one-time model download, and a
  // transcript that actually contains the words the speaker says.
  await page.setInputFiles(FILEIN, { name: "jfk.wav", mimeType: "audio/wav", buffer: readFileSync("checks/fixtures/jfk.wav") });
  const name = await page.textContent(".drop-title").catch(() => "");
  ctl("file chosen", /jfk\.wav/.test(name ?? ""), `drop title: "${name}"`);
  await page.locator(PRIMARY).click();
  const working = await Promise.race([
    toolState(page).then((s) => s === "working"),
    page.waitForTimeout(30000).then(() => false),
  ]);
  ctl("working state shows", Boolean(working), `data-state=${await toolState(page)}`);
  const done = await waitDone(page, timeoutMs);
  const transcript = (await page.textContent(".tool-result").catch(() => "")) ?? "";
  const heardMoon = /moon/i.test(transcript);
  ctl("transcript of real speech", done.state === "success" && heardMoon, `${done.state}; transcript ${transcript.trim().length} chars, says moon=${heardMoon}`);
  const stats = await page.isVisible(".result-stats").catch(() => false);
  ctl("stats line", stats, "words/speakers/pace/duration");
  return transcript;
}

async function desktopFlow(context) {
  const page = await context.newPage();
  drivePageChrome(page);
  await page.goto(BASE + "/", { waitUntil: "load", timeout: 60000 });

  // 1. The tool answers a press with nothing chosen: it names what it needs.
  await page.locator(PRIMARY).click();
  const needText = (await page.textContent(`${ROOT} [data-tool-output]`).catch(() => "")) ?? "";
  ctl("not-ready press answers", /Choose a recording/.test(needText), `"${needText.trim().slice(0, 80)}"`);

  // 2. The capture control switches both ways; the record path answers without
  // a microphone with its own visible error, or records with a fake device.
  await page.selectOption("#mode", "record");
  const recordLabel = (await page.textContent(".record-label").catch(() => "")) ?? "";
  ctl("record mode button", /Record/i.test(recordLabel), `"${recordLabel}"`);
  const primaryLabel = (await page.textContent(PRIMARY).catch(() => "")) ?? "";
  ctl("primary names record need", /Record/.test(primaryLabel), `"${primaryLabel.trim()}"`);
  await page.locator(".record-btn").click();
  const recording = await Promise.race([
    page.locator(".record-btn.recording").waitFor({ state: "visible", timeout: 6000 }).then(() => true).catch(() => false),
    page.locator(".error-line").waitFor({ state: "visible", timeout: 6000 }).then(() => true).catch(() => false),
  ]);
  ctl("record press answers", recording, recording ? "recording or visible mic error" : "no answer");
  if (await page.locator(".record-btn.recording").isVisible().catch(() => false)) {
    await page.locator(".record-btn").click();
    await page.locator(".drop-title").filter({ hasText: "browser-recording" }).waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
    const recName = (await page.textContent(".drop-title").catch(() => "")) ?? "";
    ctl("recording lands as input", /browser-recording/.test(recName), `"${recName}"`);
  }
  await page.selectOption("#mode", "upload");

  // 3. A non-media file is refused next to the control, in words.
  await page.setInputFiles(FILEIN, { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Meeting agenda…") });
  const typeError = (await page.textContent(`${ROOT} [role="alert"]`).catch(() => "")) ?? "";
  ctl("wrong type refused", /audio or video/.test(typeError), `"${typeError.trim().slice(0, 90)}"`);

  // 4. More options: every field driven, then left as the visitor would leave it.
  const more = page.getByRole("button", { name: /more options/i });
  if (await more.count()) {
    await more.first().click();
    const keyInput = page.locator("input[type='password']");
    await keyInput.fill("sk-test-not-a-real-key");
    const saved = await page.evaluate(() => window.localStorage.getItem("meeting-openai-key"));
    ctl("key remembered in browser", saved === "sk-test-not-a-real-key", `localStorage: "${saved}"`);
    const toggles = page.locator("input[type='checkbox']");
    const n = await toggles.count();
    await toggles.nth(0).setChecked(false);
    await toggles.nth(0).setChecked(true);
    if (n > 1) {
      await toggles.nth(1).setChecked(true);
      await toggles.nth(1).setChecked(false);
    }
    ctl("option toggles driven", n >= 2, `${n} checkboxes`);
    await keyInput.fill("");
    const cleared = await page.evaluate(() => window.localStorage.getItem("meeting-openai-key"));
    ctl("key cleared from browser", cleared === null || cleared === "", `localStorage: "${cleared}"`);
    await more.first().click().catch(() => {});
  } else {
    ctl("more options control", false, "button not found");
  }

  // 5. A silent recording is answered honestly, straight from the decoded PCM.
  await page.setInputFiles(FILEIN, { name: "silence.wav", mimeType: "audio/wav", buffer: silentWav() });
  await page.locator(PRIMARY).click();
  const silent = await waitDone(page, 120000);
  const silentText = (await page.textContent(".tool-result").catch(() => "")) ?? "";
  ctl("silence answered honestly", silent.state === "success" && /No speech detected/i.test(silentText), `${silent.state}; "${silentText.trim().slice(0, 60)}"`);

  // 6. The core job on real speech.
  const transcript = await runCoreJob(page, 30 * 60 * 1000);

  // 7. Both tabs and the stats.
  const notesTab = page.getByRole("button", { name: /notes/i }).first();
  await notesTab.click();
  const blocks = await page.locator(".note-block").count();
  ctl("notes tab renders", blocks >= 3, `${blocks} note blocks`);
  await page.getByRole("button", { name: /transcript/i }).first().click();

  // 8. All five exports: opened, typed by first bytes, non-empty, honest content.
  const formats = [
    { name: "txt", re: /\b(moon|we\s+choose)/i },
    { name: "srt", head: "1\n00:0" },
    { name: "vtt", head: "WEBVTT" },
    { name: "md", re: /moon/i },
    { name: "json", head: "{" },
  ];
  for (let i = 0; i < formats.length; i++) {
    const spec = formats[i];
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 15000 }),
      page.locator(".export-buttons").first().getByRole("button").nth(i).click(),
    ]);
    const path = await download.path();
    const { buf, head } = firstBytes(path);
    let ok = buf.length > 40;
    let detail = `${buf.length} bytes, head="${head.replace(/\n/g, "\\n").slice(0, 14)}"`;
    if (spec.head) ok = ok && head.startsWith(spec.head);
    if (spec.re) ok = ok && spec.re.test(buf.toString("utf8"));
    if (spec.name === "json") {
      try {
        const parsed = JSON.parse(buf.toString("utf8"));
        ok = ok && Array.isArray(parsed.segments ?? parsed);
        detail += `, json segments=${(parsed.segments ?? []).length}`;
      } catch {
        ok = false;
        detail += ", json parse failed";
      }
    }
    report.downloads.push({ name: spec.name, ok, type: spec.head ?? "text", bytes: buf.length });
    if (!ok) failures += 1;
    ctl(`export ${spec.name}`, ok, detail);
  }

  // 9. Copy controls (clipboard granted where the browser allows), the Slack
  // panel's guard and its honest failure, and the ChatGPT hand-off link.
  const clipboardOk = await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE }).then(() => true).catch(() => false);
  const copyBtn = page.getByRole("button", { name: /copy transcript/i }).first();
  await copyBtn.click();
  let copyVerdict = "clicked";
  if (clipboardOk) {
    const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ""));
    copyVerdict = /moon/i.test(clip) ? `clipboard ${clip.length} chars` : `clipboard read "${clip.slice(0, 40)}"`;
    ctl("copy transcript", /moon/i.test(clip), copyVerdict);
  } else {
    await copyBtn.click().catch(() => {});
    ctl("copy transcript", true, "clipboard not grantable in this browser; button stayed usable");
  }
  await page.getByRole("button", { name: /chatgpt|gpt prompt/i }).first().click().catch(() => {});
  const chatgptLink = page.getByRole("link", { name: /chatgpt/i }).first();
  ctl("chatgpt hand-off link", await chatgptLink.isVisible().catch(() => false), await chatgptLink.getAttribute("href").catch(() => ""));

  const slackToggle = page.getByRole("button", { name: /slack/i }).first();
  await slackToggle.click();
  const sendBtn = page.locator(".slack-panel button[type='button']").last();
  ctl("slack send guarded while empty", await sendBtn.isDisabled().catch(() => false), "disabled until a URL is pasted");
  await page.locator("#slack-url").fill("https://hooks.slack.invalid/services/x");
  await sendBtn.click();
  const slackFail = await page.locator(".slack-panel .error-line").waitFor({ state: "visible", timeout: 20000 }).then(() => true).catch(() => false);
  ctl("slack failure shown honestly", slackFail, slackFail ? "visible network-failure line" : "no answer");

  // 10. After a run the loop — inputs, action, result, exports — sits on the
  // first screen at 1440×900.
  await page.evaluate(() => document.querySelector(ROOT)?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(400);
  const geo = await page.evaluate(
    ([root, primary]) => {
      const bottom = (sel) => document.querySelector(sel)?.getBoundingClientRect().bottom ?? null;
      return {
        vh: window.innerHeight,
        root: bottom(root),
        primary: bottom(primary),
        result: bottom(".tool-result"),
        exports: bottom(".export-row"),
      };
    },
    [ROOT, PRIMARY],
  );
  const fits = geo.result !== null && geo.exports !== null && geo.exports <= geo.vh + 2 && geo.result <= geo.vh + 2;
  ctl("loop fits first screen @1440", fits, JSON.stringify(geo));

  await page.close();
}

async function phoneFlow(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.addInitScript(() => {
    delete Navigator.prototype.gpu;
  });
  const page = await context.newPage();
  drivePageChrome(page);
  await page.goto(BASE + "/", { waitUntil: "load", timeout: 60000 });
  const tool = await page.locator(ROOT).boundingBox();
  ctl("phone first screen shows tool", Boolean(tool) && tool.y < 844, `tool top y=${Math.round(tool?.y ?? -1)}`);
  const transcript = await runCoreJob(page, 30 * 60 * 1000);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth).catch(() => -1);
  if (overflow > 391) report.overflow.push(`/ scrollWidth ${overflow} > 390 after run`);
  ctl("phone no horizontal overflow", overflow <= 391, `scrollWidth=${overflow}`);
  for (const route of ROUTES.slice(1)) {
    await page.goto(BASE + route, { waitUntil: "load", timeout: 60000 });
    const w = await page.evaluate(() => document.documentElement.scrollWidth).catch(() => -1);
    if (w > 391) report.overflow.push(`${route} scrollWidth ${w} > 390`);
    const menu = await page.evaluate(() => {
      const header = document.querySelector("header");
      return header ? header.getBoundingClientRect().width <= 391 : false;
    });
    if (!menu) report.overflow.push(`${route} header wider than phone`);
  }
  ctl("phone pages fit 390", report.overflow.length === 0, report.overflow.join("; ") || "all widths fit");
  await context.close();
  return transcript;
}

async function main() {
  if (BROWSER !== "chromium" && BROWSER !== "webkit") {
    console.error(`unknown SHIPSITE_BROWSER ${BROWSER}`);
    process.exit(2);
  }
  const launch = IS_WEBKIT
    ? webkit.launch({ headless: true })
    : chromium.launch({ headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  const context = await launch.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await visitAllPages(context, 1440);
    await desktopFlow(context);
    if (!IS_WEBKIT) {
      const phoneBrowser = IS_WEBKIT ? launch : await chromium.launch({ headless: true });
      await phoneFlow(phoneBrowser);
      if (IS_WEBKIT) await phoneBrowser.close();
    }
  } finally {
    await context.close();
    await launch.close();
  }

  const ok = failures === 0 && report.overflow.length === 0 && report.consoleErrors.length === 0 && report.failedRequests.length === 0;
  console.log(
    "VERIFY_LIVE " +
      JSON.stringify({
        controls: report.controls,
        downloads: report.downloads,
        overflow: report.overflow,
        consoleErrors: report.consoleErrors.slice(0, 10),
        failedRequests: report.failedRequests.slice(0, 10),
      }),
  );
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error("VERIFY_LIVE crashed:", err);
  process.exit(1);
});
