import assert from "node:assert/strict";
import { openSettings } from "./smoke-settings.mjs";

// Shortcuts in a test instance: a stand-in takes the combinations (none reaches the owner's desktop) and refuses
// Ctrl+Alt+F12 as if another app held it. The test leaves no shortcut behind but the default one.
export async function testShortcuts(page, shot) {
  await openSettings(page, "Atalhos");
  const section = page.locator(".shortcuts-settings");
  await section.waitFor();
  await section.getByRole("button", { name: "Abrir o painel rápido: Ctrl+Alt+Shift+0" }).waitFor();

  // A profile takes a recorded combination.
  const profileField = section.getByRole("button", { name: /^Studio QA: / });
  await profileField.click();
  await section.getByText("Aperte a combinação…").waitFor();
  await page.keyboard.press("Control+Alt+KeyP");
  await section.getByRole("button", { name: "Studio QA: Ctrl+Alt+P" }).waitFor();
  assert.equal((await page.evaluate(() => window.api.listProfiles())).profiles.find((item) => item.name === "Studio QA").shortcut, "Ctrl+Alt+P");

  // The same combination cannot go to an action; a combination Windows refuses is shown as refused.
  const open = section.getByRole("button", { name: /^Abrir o DeskSwitch: / });
  await open.click();
  await page.keyboard.press("Control+Alt+KeyP");
  await section.locator(".shortcut-problem").getByText("Já é o atalho de Studio QA.").waitFor();
  await open.click();
  await page.keyboard.press("Control+Alt+F12");
  await section.locator(".shortcut-problem").getByText("O Windows recusou: outro app já usa essa combinação.").waitFor();
  await shot("shortcuts", section);
  await assert.rejects(page.evaluate(() => window.api.setShortcut("awake", "Shift+K")));

  // Backspace and the clear button remove them.
  await open.click();
  await page.keyboard.press("Backspace");
  await section.getByRole("button", { name: "Abrir o DeskSwitch: Sem atalho" }).waitFor();
  await section.getByRole("button", { name: "Remover atalho: Studio QA" }).click();
  await section.getByRole("button", { name: "Studio QA: Sem atalho" }).waitFor();
  assert.equal((await page.evaluate(() => window.api.getPreferences())).shortcuts.open, null);
}
