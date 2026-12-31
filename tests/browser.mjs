import { chromium } from "playwright";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer } from "node:https";
import { createHash, X509Certificate } from "node:crypto";
import { devNull } from "node:os";
import { join, resolve, dirname } from "node:path";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";

const base = resolve(".test-data");
mkdirSync(base, { recursive: true });
const work = mkdtempSync(join(base, "browser-"));
const profile = join(work, "profile");
const downloads = join(work, "downloads");
const channel = process.env.CHANNEL || "chrome";
const requests = [];
let ctx, server;

function fixtureMedia() {
  // Serve a synthetic MP4 from loopback only, in an isolated browser profile.
  const certPath = join(work, "localhost.crt");
  const keyPath = join(work, "localhost.key");
  execFileSync("openssl", ["req", "-config", devNull, "-x509", "-newkey", "rsa:2048",
    "-nodes", "-keyout", keyPath, "-out", certPath, "-days", "1", "-subj", "/CN=localhost"], { stdio: "pipe" });
  const cert = readFileSync(certPath);
  const key = readFileSync(keyPath);
  const pub = new X509Certificate(cert).publicKey.export({ type: "spki", format: "der" });
  const pin = createHash("sha256").update(pub).digest("base64");
  const mp4Path = join(work, "sample.mp4");
  const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);
  ffmpeg("-f", "lavfi", "-i", "testsrc2=duration=1:size=512x288:rate=10", "-c:v", "libx264",
    "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", mp4Path);
  const mp4 = readFileSync(mp4Path);
  const thumb = ffmpeg("-i", mp4Path, "-frames:v", "1", "-f", "mjpeg", "-");
  const native = ffmpeg("-i", mp4Path, "-vf", "scale=120:-1", "-f", "gif", "-");
  server = createServer({ cert, key }, (req, res) => {
    requests.push(req.url);
    if (req.url.startsWith("/tweet_video_thumb/")) res.writeHead(200, {"Content-Type":"image/jpeg"}).end(thumb);
    else if (req.url === "/media/native.gif") res.writeHead(200, {"Content-Type":"image/gif"}).end(native);
    else if (req.url === "/tweet_video/unavailable.mp4") res.writeHead(403).end();
    else if (req.url.startsWith("/tweet_video/")) res.writeHead(200, {"Content-Type":"video/mp4"}).end(mp4);
    else res.writeHead(404).end();
  });
  return { pin, native };
}

function verify(name, width) {
  const file = join(downloads, name);
  const buffer = readFileSync(file);
  assert.equal(buffer.subarray(0, 6).toString(), "GIF89a");
  assert.ok(buffer.includes(Buffer.from("NETSCAPE2.0\x03\x01\x00\x00")));
  const stream = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", file])).streams[0];
  assert.equal(stream.codec_name, "gif");
  assert.equal(stream.width, width);
  assert.equal(+stream.duration, 1);
  assert.equal(+stream.nb_frames, 10);
  console.log("Verified", name, stream.width, "×", stream.height, stream.nb_frames, "frames");
}

const markup = `<!doctype html><meta charset="utf-8">
<style>
  body{margin:16px;width:512px;font:14px system-ui}
  article>div {width:512px;height:288px;overflow:hidden;border-radius:16px;background:#ddd}
  video,img {width:100%;height:100%;object-fit:cover} article{margin-bottom:20px}
</style>
<article><a href="/alice/status/123"><time>10:00</time></a>
  <div data-testid="videoComponent" id="first"><div data-testid="videoPlayer">
    <video preload="none" poster="https://pbs.twimg.com/tweet_video_thumb/abC-_1?format=jpg&name=large" loop muted></video>
  </div></div>
</article>
<article><a href="/bob/status/456"><time>10:01</time></a>
  <div data-testid="videoComponent" id="second">
    <video preload="none" poster="https://pbs.twimg.com/tweet_video_thumb/second.jpg">
      <source src="https://video.twimg.com/tweet_video/second.mp4?tag=7">
    </video>
  </div>
</article>
<article><div id="ordinary">
  <video preload="none" loop muted src="https://video.twimg.com/ext_tw_video/other.mp4"></video>
</div></article>`;

try {
  const { pin, native } = fixtureMedia();
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  const address = "127.0.0.1:" + server.address().port;
  mkdirSync(join(profile, "Default"), { recursive: true });
  mkdirSync(downloads);
  writeFileSync(join(profile, "Default", "Preferences"), JSON.stringify({
    download: { default_directory: downloads, prompt_for_download: false }
  }));
  ctx = await chromium.launchPersistentContext(profile, {
    channel, headless: true, locale: channel === "chrome" ? "zh-CN" : "en-US",
    ignoreDefaultArgs: ["--disable-extensions"],
    args: [
      "--enable-unsafe-extension-debugging", "--no-proxy-server",
      "--ignore-certificate-errors-spki-list=" + pin,
      "--host-resolver-rules=MAP video.twimg.com " + address + ",MAP pbs.twimg.com " + address
    ]
  });
  ctx.setDefaultTimeout(10000);
  const errors = [];
  ctx.on("weberror", e => errors.push(e.error().message));
  const cdp = await ctx.browser().newBrowserCDPSession();
  await cdp.send("Browser.setDownloadBehavior", { behavior: "default" });
  const { id } = await cdp.send("Extensions.loadUnpacked", { path: resolve("extension") });
  if (!ctx.serviceWorkers().some(w => w.url().includes(id))) await ctx.waitForEvent("serviceworker");
  console.log("Loaded extension in", channel, ctx.browser().version());
  await ctx.route("https://x.com/**", r => r.fulfill({ contentType: "text/html", body: markup }));
  const page = ctx.pages()[0];
  await page.goto("https://x.com/alice/status/123");
  const first = page.locator("#first .xgs-save");
  await first.waitFor();
  assert.equal(await first.innerText(), "Save GIF");
  assert.equal(await first.getAttribute("lang"), "en");
  assert.equal(await page.locator(".xgs-save").count(), 2);
  assert.equal(await page.locator("#ordinary .xgs-save").count(), 0);
  await page.locator("#first").screenshot({ path: join(base, "button.png") });
  const panel = await ctx.newPage();
  await panel.goto("chrome-extension://" + id + "/popup.html");
  await panel.locator("#empty").waitFor();
  assert.equal(await panel.locator("#language").inputValue(), "en");
  assert.equal(await panel.locator("#empty-title").innerText(), "Save a GIF from X");
  assert.equal(await panel.evaluate(() => chrome.runtime.getManifest().name), "GIF Saver for X (Twitter)");
  await panel.locator("body").screenshot({ path: join(base, "empty.png") });
  await page.bringToFront();
  await panel.evaluate(() => init());
  await panel.locator("#items li").first().waitFor();
  assert.equal(await panel.locator("#items li").count(), 2);
  assert.equal(await panel.locator("button").first().innerText(), "Save GIF");
  assert.equal(await panel.locator("legend").innerText(), "GIF quality");
  assert.equal(await panel.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await panel.locator("body").screenshot({ path: join(base, "panel.png") });
  assert.ok(!requests.some(url => url.startsWith("/tweet_video/")));
  await first.click();
  await page.locator('#first [data-state="success"], #first [data-state="error"]').waitFor();
  assert.equal(await first.innerText(), "Saved");
  verify("X_alice_123_abC-_1.gif", 512);

  await panel.locator("#language").selectOption("zh-CN");
  await page.locator('#second .xgs-save[lang="zh-CN"]').waitFor();
  assert.equal(await page.locator("#second .xgs-save").innerText(), "保存 GIF");
  assert.equal(await panel.locator("legend").innerText(), "导出画质");
  assert.equal(await panel.locator("button").last().innerText(), "保存 GIF");
  await page.bringToFront();
  await panel.reload();
  await panel.locator('#items li').first().waitFor();
  assert.equal(await panel.locator("#language").inputValue(), "zh-CN");
  assert.equal(await panel.locator("html").getAttribute("lang"), "zh-CN");
  await panel.locator("body").screenshot({ path: join(base, "panel-zh.png") });
  await panel.locator('[value="compact"]').check();
  await panel.waitForFunction(async () => (await chrome.storage.local.get("compact")).compact);
  await panel.locator("#items li").nth(1).locator("button").click();
  await panel.close();
  await page.locator('#second [data-state="success"]').waitFor();
  assert.equal(await page.locator("#second .xgs-save").innerText(), "已保存");
  verify("X_bob_456_second.gif", 420);
  assert.ok(requests.includes("/tweet_video/second.mp4?tag=7"));

  // Virtualized posts may be reused, removed, or added without navigation.
  await page.evaluate(() => {
    document.querySelector("#first video").poster = "https://pbs.twimg.com/ext_tw_video_thumb/123.jpg";
    document.querySelector("#second").remove();
    const div = document.createElement("div");
    div.id = "lazy";
    const img = new Image();
    img.src = "https://pbs.twimg.com/tweet_video_thumb/unavailable.jpg";
    div.append(img);
    document.body.prepend(div);
  });
  const lazy = page.locator("#lazy .xgs-save");
  await lazy.waitFor();
  assert.equal(await page.locator(".xgs-save").count(), 1);
  await lazy.click();
  await page.locator('#lazy [data-state="error"]').waitFor();
  assert.equal(await lazy.innerText(), "无法读取动图 (403)");
  const worker = ctx.serviceWorkers().find(w => w.url().includes(id));
  await worker.evaluate(() => chrome.storage.local.set({ language: "en" }));
  await page.locator('#lazy .xgs-save[lang="en"]').waitFor();
  assert.equal(await lazy.innerText(), "GIF unavailable (403)");
  await page.evaluate(() => { document.querySelector("#lazy img").src = "https://pbs.twimg.com/media/native.gif"; });
  await page.locator('#lazy [data-state="idle"]').waitFor();
  await lazy.click();
  await page.locator('#lazy [data-state="success"]').waitFor();
  assert.deepEqual(readFileSync(join(downloads, "X_alice_123_native.gif")), native);

  await page.evaluate(() => {
    const group = document.createElement("article");
    group.innerHTML = '<div id="third" data-testid="videoComponent"><video preload="none" src="blob:https://x.com/player" poster="https://pbs.twimg.com/tweet_video_thumb/third.jpg"></video><img src="https://pbs.twimg.com/tweet_video_thumb/third.jpg"></div><div id="fourth"></div>';
    document.body.prepend(group);
  });
  const third = page.locator("#third .xgs-save");
  const fourth = page.locator("#fourth .xgs-save");
  await third.waitFor();
  assert.equal(await third.count(), 1);
  await page.evaluate(() => {
    document.querySelector("#fourth").style.backgroundImage = "url(https://pbs.twimg.com/tweet_video_thumb/fourth.jpg)";
  });
  await fourth.waitFor();
  await third.click();
  await fourth.click();
  await page.locator('#fourth [data-state="success"]').waitFor();
  verify("X_third.gif", 420);
  verify("X_fourth.gif", 420);
  assert.ok(requests.indexOf("/tweet_video/third.mp4") < requests.indexOf("/tweet_video/fourth.mp4"));
  await page.evaluate(() => { document.querySelector("#fourth").style.backgroundImage = ""; });
  await fourth.waitFor({ state: "detached" });
  assert.deepEqual(errors, []);
  console.log("Passed English default, live language changes, stored preference, localized errors and GIF downloads");
} finally {
  await ctx?.close();
  server?.close();
  if (dirname(work) === base && work.startsWith(join(base, "browser-"))) {
    rmSync(work, { recursive: true, force: true, maxRetries: 4 });
  }
}
