// The pictures of the READMEs, in English and Portuguese: the built app with fixture monitors, an isolated profile and
// test data only. Nothing is read from the real monitors or from the owner's data. Run after npm run build:
// node scripts/docs-shots.mjs
import { execFileSync, spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import electron from "electron";

const out = "docs/images";
const languages = [
  { code: "en", button: "English", desk: "Main desk", work: "Work", night: "Night" },
  { code: "pt-BR", button: "Português do Brasil", desk: "Mesa principal", work: "Trabalho", night: "Noite" },
];

async function capture(language) {
  const profile = await mkdtemp(join(tmpdir(), "deskswitch-docs-"));
  const studio = { path: "fixture:portrait", name: "Studio 27" };
  const desk = { path: "fixture:primary", name: "Panel 24" };
  await writeFile(
    join(profile, "input-profiles.json"),
    JSON.stringify([
      {
        id: "work",
        name: language.work,
        targets: [
          { ...studio, input: 17, levels: { brightness: 30 } },
          { ...desk, input: 15 },
        ],
        shortcut: "Ctrl+Alt+1",
      },
      { id: "night", name: language.night, targets: [{ ...studio, levels: { brightness: 20 } }], schedule: { days: [1, 2, 3, 4, 5], at: 22 * 60 + 30 } },
    ]),
  );
  await writeFile(join(profile, "monitor-aliases.json"), JSON.stringify([{ ...desk, alias: language.desk }]));
  await writeFile(
    join(profile, "input-computers.json"),
    JSON.stringify([
      { path: studio.path, model: studio.name, connector: 10, input: 15, computer: "Desktop" },
      { path: studio.path, model: studio.name, connector: 10, input: 17, computer: "Notebook" },
      { path: desk.path, model: desk.name, connector: 5, input: 15, computer: "Desktop" },
    ]),
  );
  const env = { ...process.env, DESKSWITCH_TEST_USER_DATA: profile, DESKSWITCH_FIXTURE: "1", DESKSWITCH_FIXTURE_TOPOLOGY: "monitors" };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_RENDERER_URL;
  const child = spawn(electron, [".", `--user-data-dir=${profile}`, "--remote-debugging-port=0"], { env, windowsHide: true });
  try {
    const endpoint = await new Promise((resolve, reject) => {
      let text = "";
      const read = (chunk) => {
        text = (text + chunk).slice(-16000);
        const match = text.match(/DevTools listening on (ws:\/\/\S+)/);
        if (match) resolve(match[1]);
      };
      child.stdout.on("data", read);
      child.stderr.on("data", read);
      setTimeout(() => reject(new Error("no DevTools endpoint")), 30000);
    });
    const browser = await chromium.connectOverCDP(endpoint);
    const context = browser.contexts()[0];
    const page = context.pages()[0] ?? (await context.waitForEvent("page", { timeout: 10000 }));
    const shot = async (theme, name) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(out, `${name}.${language.code}.png`) });
    };
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.locator(".bar").waitFor({ timeout: 20000 });
    // The computer of the pictures has an example name: the name of the machine that takes them never shows.
    await page.evaluate(() => window.api.renameComputer("Desktop"));
    await page.locator(".tab").nth(3).click();
    await page.getByRole("button", { name: language.button, exact: true }).click();
    // The map with the desk's main screen selected.
    await page.locator(".tab").nth(0).click();
    await page.locator(".tile").nth(3).waitFor();
    await page.waitForFunction(() => document.querySelector(".bar-tools .icon-btn")?.disabled === false);
    await page.locator(".rail button").nth(1).click();
    await page.locator(".side .inspector").waitFor();
    await shot("dark", "monitors");
    // A profile open in the editor.
    await page.locator(".tab").nth(1).click();
    await page.locator(".profile").first().locator(".profile-actions .btn.quiet").first().click();
    await page.locator(".editor").waitFor();
    await shot("light", "profile");
    await browser.close().catch(() => {});
  } finally {
    if (child.exitCode === null && child.pid) execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true });
    await rm(profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
}

await mkdir(out, { recursive: true });
for (const language of languages) await capture(language);
console.log("docs: pictures written to docs/images");
