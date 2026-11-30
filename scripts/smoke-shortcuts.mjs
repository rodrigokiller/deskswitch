import assert from "node:assert/strict";
import { openSettings } from "./smoke-settings.mjs";

// Shortcuts in a test instance: a stand-in takes the combinations (none reaches the owner's desktop) and refuses
// Ctrl+Alt+F12 as if another app held it. The test leaves no shortcut behind but the default ones.
export async function testShortcuts(page, shot) {
  await openSettings(page, "Atalhos");
  const section = page.locator(".shortcuts-settings");
  await section.waitFor();
  await section.getByRole("button", { name: "Abrir o painel rápido: Ctrl+Alt+Shift+0" }).waitFor();
  await section.getByRole("button", { name: "Hora do Café: Ctrl+Alt+Shift+C" }).waitFor();
  const rows = section.locator(".pref");
  const search = section.getByRole("searchbox", { name: "Buscar atalho" });
  const back = page.getByRole("button", { name: "Voltar", exact: true });
  const forward = page.getByRole("button", { name: "Avançar", exact: true });

  // The search finds a shortcut by its name or by its keys, whatever the accents; Esc clears it.
  await search.fill("home");
  await rows.filter({ hasText: "Trazer as telas para este computador" }).waitFor();
  assert.equal(await rows.count(), 1);
  await search.fill("ctrl shift c");
  await rows.filter({ hasText: "Hora do Café" }).waitFor();
  assert.equal(await rows.count(), 1);
  await search.fill("cafe");
  assert.equal(await rows.count(), 1);
  await search.fill("nada disso");
  await section.getByText("Nenhum atalho com “nada disso”.").waitFor();
  assert.equal(await rows.count(), 0);
  await search.press("Escape");
  assert.equal(await search.inputValue(), "");
  await rows.nth(5).waitFor();

  // A profile takes a recorded combination.
  const profileField = section.getByRole("button", { name: /^Studio QA: / });
  await profileField.click();
  await section.getByText("Aperte a combinação…").waitFor();
  await page.keyboard.press("Control+Alt+KeyP");
  await section.getByRole("button", { name: "Studio QA: Ctrl+Alt+P" }).waitFor();
  assert.equal((await page.evaluate(() => window.api.listProfiles())).profiles.find((item) => item.name === "Studio QA").shortcut, "Ctrl+Alt+P");

  // The same combination is not taken by an action: the field keeps listening and says whose it is.
  await search.fill("abrir");
  assert.equal(await rows.count(), 2);
  const open = section.getByRole("button", { name: /^Abrir o DeskSwitch: / });
  await open.click();
  await page.keyboard.press("Control+Alt+KeyP");
  const taken = section.locator(".shortcut-taken");
  await taken.getByText("Usado por: Studio QA").waitFor();
  await taken.locator("kbd").getByText("Ctrl+Alt+P", { exact: true }).waitFor();
  assert.equal(await open.getAttribute("data-recording"), "true");
  assert.equal((await page.evaluate(() => window.api.getPreferences())).shortcuts.open, null);
  await shot("shortcuts-taken", section);

  // "See both" narrows the list to the two shortcuts, as a step of the window's history.
  assert.equal(await back.isEnabled(), true);
  await taken.getByRole("button", { name: "Ver os dois", exact: true }).click();
  await section.locator(".shortcut-pair").getByText("Só os dois atalhos que disputam").waitFor();
  assert.equal(await rows.count(), 2);
  await rows.filter({ hasText: "Abrir o DeskSwitch" }).waitFor();
  await rows.filter({ hasText: "Studio QA" }).waitFor();
  assert.equal(await search.count(), 0);
  assert.equal(await section.locator("[data-recording]").count(), 0);
  await shot("shortcuts-pair", section);

  // Back finds the list as it was left: the search, and the field still being recorded with what it was refused.
  await back.click();
  await taken.getByText("Usado por: Studio QA").waitFor();
  assert.equal(await search.inputValue(), "abrir");
  assert.equal(await rows.count(), 2);
  assert.equal(await open.getAttribute("data-recording"), "true");
  assert.equal(await open.evaluate((button) => button === document.activeElement), true);
  assert.equal(await forward.isEnabled(), true);

  // With the other shortcut removed in the narrowed list, going back offers the combination that is free now.
  await taken.getByRole("button", { name: "Ver os dois", exact: true }).click();
  await section.getByRole("button", { name: "Remover atalho: Studio QA" }).click();
  await section.getByRole("button", { name: "Studio QA: Sem atalho" }).waitFor();
  await back.click();
  await taken.getByText("ficou livre.").waitFor();
  await taken.getByRole("button", { name: "Usar", exact: true }).click();
  await section.getByRole("button", { name: "Abrir o DeskSwitch: Ctrl+Alt+P" }).waitFor();
  assert.equal((await page.evaluate(() => window.api.getPreferences())).shortcuts.open, "Ctrl+Alt+P");
  await search.fill("");

  // Alt+Left and Alt+Right walk the same history; "Show all" in a narrowed list is a step forward too.
  await page.locator(".tab").nth(0).click();
  await page.locator(".tab[aria-current=page]").getByText("Monitores", { exact: true }).waitFor();
  await page.keyboard.press("Alt+ArrowLeft");
  await section.waitFor();
  await page.keyboard.press("Alt+ArrowRight");
  await page.locator(".tab[aria-current=page]").getByText("Monitores", { exact: true }).waitFor();
  await page.keyboard.press("Alt+ArrowLeft");
  await section.waitFor();

  // A combination Windows refuses is shown as refused.
  await open.click();
  await page.keyboard.press("Control+Alt+F12");
  await section.locator(".shortcut-problem").getByText("O Windows recusou: outro app já usa essa combinação.").waitFor();
  await shot("shortcuts", section);
  await assert.rejects(page.evaluate(() => window.api.setShortcut("awake", "Shift+K")));
  await assert.rejects(page.evaluate(() => window.api.setShortcut("open", "Ctrl+Alt+Shift+C")));

  // Backspace and the clear button remove them.
  await open.click();
  await page.keyboard.press("Backspace");
  await section.getByRole("button", { name: "Abrir o DeskSwitch: Sem atalho" }).waitFor();
  assert.equal((await page.evaluate(() => window.api.getPreferences())).shortcuts.open, null);
  assert.equal((await page.evaluate(() => window.api.listProfiles())).profiles.find((item) => item.name === "Studio QA").shortcut, undefined);
}
