import assert from "node:assert/strict";
import { openSettings } from "./smoke-settings.mjs";

// The quick panel opened by the test hook (no tray click, no global shortcut on the owner's desktop): every monitor's
// inputs and brightness, a profile run through the main window, its own short channel list, and closing to the tray.
export async function testQuickPanel({ page, context, theme, shot, exit, secondInstance }) {
  let quick;
  for (let attempt = 0; attempt < 100 && !quick; attempt++) {
    quick = context.pages().find((candidate) => candidate.url().includes("view=quick"));
    if (!quick) await page.waitForTimeout(100);
  }
  assert.ok(quick, "the quick panel page opened");
  await quick.emulateMedia({ colorScheme: theme, reducedMotion: theme === "dark" ? "reduce" : "no-preference" });
  const board = quick.locator(".board");
  await board.locator(".board-row").nth(3).waitFor();
  await quick.getByRole("slider", { name: "Brilho de todos os monitores juntos" }).waitFor();
  // Each monitor's input keys, the confirmed one lit; a monitor without a readable list has none.
  const rows = board.locator(".board-row");
  await rows.nth(1).locator(".key[data-current]").getByText("HDMI 1", { exact: true }).waitFor();
  assert.equal(await rows.nth(2).locator(".key").count(), 0);
  await quick.locator(".quick-profiles .quick-keys, .quick-profiles .muted").first().waitFor();

  // One click switches through the main process; the main window shows it as if its own key had done it.
  await rows.nth(0).locator("button.key").filter({ hasText: "DP 1" }).click();
  await rows.nth(0).locator(".key[data-current]").getByText("DP 1", { exact: true }).waitFor();
  assert.equal((await page.evaluate(() => window.api.getKnownDisplays())).find((item) => item.target.id === "fixture:portrait").input, 15);
  await page.locator('.tile[data-id="fixture:portrait"] .key[data-current], .key[data-current]').filter({ hasText: "DP 1" }).first().waitFor();
  await assert.rejects(quick.evaluate(() => window.api.quickSwitch("fixture:right", "Panel 24", 15)));
  await assert.rejects(page.evaluate(() => window.api.quickSwitch("fixture:portrait", "Studio 27", 17)));
  await rows.nth(0).locator("button.key").filter({ hasText: "HDMI 1" }).click();
  await rows.nth(0).locator(".key[data-current]").getByText("HDMI 1", { exact: true }).waitFor();

  // A profile saved in the main window reaches the open panel; running it goes through the main window and back.
  await page.evaluate(() => window.api.saveProfile({ id: "night", name: "Noite", targets: [{ path: "fixture:primary", name: "Panel 24", levels: { brightness: 20 } }] }));
  await quick.getByRole("button", { name: "Aplicar perfil: Noite" }).click();
  await quick.locator(".quick-profiles .fader-status").getByText("Noite: 1/1 confirmados.").waitFor();
  assert.equal((await page.evaluate(() => window.api.readPicture("fixture:primary", "Panel 24"))).brightness.current, 20);
  await page.locator(".results").getByText("Noite", { exact: true }).waitFor();
  await quick.locator(".quick-profiles .quick-key").filter({ hasText: "Noite" }).waitFor();

  // The window wraps its content.
  await quick
    .waitForFunction(() => Math.abs(innerHeight - document.querySelector(".quick-panel").getBoundingClientRect().height) <= 2, null, { timeout: 5000, polling: 100 })
    .catch(async (error) => {
      console.log(
        await quick.evaluate(() => ({
          inner: innerHeight,
          outer: outerHeight,
          content: document.querySelector(".quick-panel").getBoundingClientRect().height,
          screen: screen.availHeight,
          dpr: devicePixelRatio,
        })),
      );
      throw error;
    });
  await shot("quick", quick.locator(".quick-panel"));

  // Coffee break: hidden, Keep awake has no part of the panel; shown again, it comes back.
  await quick.locator(".quick-awake").waitFor();
  await page.evaluate(() => window.api.updateAwake({ hidden: true }));
  await quick.locator(".quick-awake").waitFor({ state: "detached" });
  assert.equal(await quick.evaluate(() => /acordad|keep awake/i.test(document.body.innerHTML)), false);
  await page.evaluate(() => window.api.updateAwake({ hidden: false }));
  await quick.locator(".quick-awake").waitFor();

  // The panel reaches only what it shows: no input switch, no settings, no window chrome.
  await assert.rejects(quick.evaluate(() => window.api.switchInput("fixture:primary", "Panel 24", 15)));
  await assert.rejects(quick.evaluate(() => window.api.setPreference("closeToTray", true)));
  await assert.rejects(quick.evaluate(() => window.api.listDisplays()));
  await assert.rejects(page.evaluate(() => window.api.resizeQuick(300)));
  await quick.keyboard.press("Escape");

  // Window settings: kept by the main process. The native close button cannot be pressed from here (a page's own
  // window.close() skips the close event), so closing to the tray is checked by hand; the choice itself is checked.
  await openSettings(page, "Geral");
  const closing = page.getByRole("group", { name: "Ao fechar a janela" });
  await closing.getByRole("button", { name: "Manter na bandeja" }).click();
  await closing.locator("button[aria-pressed=true]").getByText("Manter na bandeja").waitFor();
  assert.equal((await page.evaluate(() => window.api.getPreferences())).closeToTray, true);
  await page.getByText("Iniciar com o Windows vale para o app instalado.").waitFor();
  await shot("settings-window", page.locator(".settings-col section").filter({ hasText: "Janela e bandeja" }));
  // A second launch hands over to the running app and ends at once.
  await secondInstance();
  assert.equal(await Promise.race([exit.then(() => "exited"), new Promise((resolve) => setTimeout(() => resolve("running"), 500))]), "running");
  await page.evaluate(() => window.api.removeProfile("night"));
  await closing.getByRole("button", { name: "Sair", exact: true }).click();
  await closing.locator("button[aria-pressed=true]").getByText("Sair", { exact: true }).waitFor();
}
