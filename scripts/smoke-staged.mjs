// The update prepared beside the app, end to end, on a copy of the packaged app (release/win-unpacked, from npm run
// dist:dir or dist) in a temporary folder. A local feed serves a newer "version" (the same build plus a marker file);
// the copy downloads and unpacks it beside itself, and Restart and update swaps the folders and opens it again. The
// installed DeskSwitch is never touched: the copy is a test instance with its own data folder and fixture monitors,
// and the swap only changes an app-list entry whose install folder is the temporary copy, of which there is none.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { createReadStream, existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { chromium } from "playwright-core";
import { packageStaged } from "./staged-package.mjs";

const unpacked = join(process.cwd(), "release", "win-unpacked");
if (!existsSync(join(unpacked, "DeskSwitch.exe"))) throw new Error("Run npm run dist:dir first.");
const root = await mkdtemp(join(tmpdir(), "deskswitch-staged-"));
const install = join(root, "DeskSwitch");
const profile = join(root, "profile");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// DeskSwitch processes running from a folder, by path, so nothing else is counted or closed.
const running = (folder) => {
  const query = [
    `$prefix = '${folder}\\'`,
    `$found = Get-CimInstance Win32_Process -Filter "Name='DeskSwitch.exe'" | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase) }`,
    "@($found | ForEach-Object { $_.ProcessId }) -join ','",
  ].join("; ");
  const out = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-C", query], { encoding: "utf8", windowsHide: true }).trim();
  return out ? out.split(",").map(Number) : [];
};
const stop = (folder) => {
  for (const pid of running(folder)) {
    try {
      execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    } catch {
      // Already gone with its parent.
    }
  }
};

let server = null;
let child = null;
let output = "";
try {
  await cp(unpacked, install, { recursive: true });
  // What the installer would have left in the install folder and the package does not carry.
  await writeFile(join(install, "Uninstall DeskSwitch.exe"), "stand-in");
  const newer = join(root, "build-new");
  await cp(unpacked, newer, { recursive: true });
  await writeFile(join(newer, "staged-marker.txt"), "9.9.9");
  const feed = join(root, "feed");
  await mkdir(feed);
  const zipping = Date.now();
  const pack = await packageStaged(newer, feed, "9.9.9");
  console.log(`package: ${(pack.data.size / 1024 / 1024).toFixed(1)} MB, ${pack.data.files} entries, ${((Date.now() - zipping) / 1000).toFixed(1)} s to zip`);
  await rm(newer, { recursive: true, force: true });
  server = createServer((request, response) => {
    const file = join(feed, basename(new URL(request.url, "http://local").pathname));
    if (!existsSync(file)) return void response.writeHead(404).end();
    createReadStream(file).pipe(response);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;

  const env = { ...process.env, DESKSWITCH_TEST_USER_DATA: profile, DESKSWITCH_FIXTURE: "1", DESKSWITCH_TEST_STAGED_FEED: `http://127.0.0.1:${port}` };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_RENDERER_URL;
  child = spawn(join(install, "DeskSwitch.exe"), [`--user-data-dir=${profile}`, "--remote-debugging-port=0"], { env, cwd: root, windowsHide: true });
  const endpoint = await new Promise((resolve, reject) => {
    let text = "";
    const read = (chunk) => {
      output = (output + chunk).slice(-20000);
      text = (text + chunk).slice(-16000);
      const match = text.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) resolve(match[1]);
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    setTimeout(() => reject(new Error("The copy did not open")), 40000);
  });
  const browser = await chromium.connectOverCDP(endpoint);
  const page = browser.contexts()[0].pages()[0] ?? (await browser.contexts()[0].waitForEvent("page"));
  await page.locator(".bar, .boot").first().waitFor({ timeout: 30000 });

  // Download and unpack beside the copy.
  const states = new Set();
  await page.evaluate(() => window.api.checkForUpdates());
  const end = Date.now() + 180000;
  let status = null;
  while (Date.now() < end) {
    status = await page.evaluate(() => window.api.getUpdateStatus());
    states.add(status.state);
    if (status.state === "ready" || status.state === "error") break;
    await wait(150);
  }
  assert.equal(status?.state, "ready", JSON.stringify(status));
  assert.equal(status.version, "9.9.9");
  assert.equal(status.fast, true);
  assert.ok(states.has("downloading") && states.has("preparing"), [...states].join(","));
  assert.ok(existsSync(join(`${install}.next`, "staged-marker.txt")));
  console.log(`prepared beside the copy (${[...states].join(" > ")})`);

  // Restart and update: the copy quits, the folders swap and the new one opens.
  const pressed = Date.now();
  await page.evaluate(() => window.api.installUpdate()).catch(() => {});
  // The copy closes by itself; the connection ends with it.
  await Promise.race([once(child, "exit"), wait(20000)]);
  child = null;
  let reopened = 0;
  while (Date.now() - pressed < 40000) {
    if (existsSync(join(install, "staged-marker.txt")) && running(install).length) {
      reopened = Date.now() - pressed;
      break;
    }
    await wait(200);
  }
  assert.ok(reopened, "The new version did not open from the install folder");
  assert.ok(existsSync(join(install, "Uninstall DeskSwitch.exe")), "The uninstaller was not carried over");
  for (let i = 0; i < 50 && existsSync(`${install}.old`); i++) await wait(200);
  assert.ok(!existsSync(`${install}.old`), "The old folder stayed behind");
  assert.ok(!existsSync(`${install}.next`), "The next folder stayed behind");
  console.log(`staged update: swapped and reopened ${(reopened / 1000).toFixed(1)} s after Restart and update`);
  const log = join(profile, "staged-cache", "swap.log");
  if (existsSync(log)) console.log("swap.log:", (await readFile(log, "utf8")).trim().split(/\r?\n/).join(" | "));
} catch (error) {
  const log = join(profile, "staged-cache", "swap.log");
  console.log("swap.log:", existsSync(log) ? await readFile(log, "utf8") : "(none)");
  const lines = output.split(/\r?\n/).filter((line) => line && !/DevTools|GPU|gpu_|Autofill/.test(line));
  console.log("app output:", lines.slice(-30).join(" | "));
  console.log(
    `folders: install ${existsSync(install)}, marker ${existsSync(join(install, "staged-marker.txt"))}, next ${existsSync(`${install}.next`)}, old ${existsSync(`${install}.old`)}; running ${running(install).join(",") || "none"}`,
  );
  throw error;
} finally {
  if (child && child.exitCode === null && child.pid) {
    try {
      execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    } catch {
      // Already gone.
    }
  }
  stop(install);
  server?.close();
  await wait(500);
  await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
