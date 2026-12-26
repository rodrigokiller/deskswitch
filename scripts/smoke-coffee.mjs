import assert from "node:assert/strict";
import { openMore, openSettings } from "./smoke-settings.mjs";

// Coffee break in a test instance: no global shortcut is taken on the owner's desktop, so the test hides Keep awake
// with the button of its page and shows it again through the same request the key makes. Hidden, nothing in the window
// shows or names Keep awake, and what was on keeps working. The test leaves everything as it found it.
export async function testCoffee(page, shot) {
  const hasAwake = () => page.evaluate(() => /acordad|keep awake/i.test(document.body.innerHTML));
  await page.evaluate(() => window.api.setAwake({ mode: "on" }, false));
  await page.locator(".awake-btn[data-active]").waitFor();
  await page.evaluate(() => window.api.saveProfile({ id: "only-awake", name: "Reunião", targets: [], awake: [{ computer: "this", mode: 60 }] }));
  await page.locator(".tab").nth(1).click();
  await page.locator(".profile").filter({ hasText: "Reunião" }).waitFor();

  // Its page says which key it is and leads to the place where the key is changed; back returns to the page.
  await openSettings(page, "Manter acordado");
  await openMore(page, ".awake-settings");
  const coffee = page.locator(".coffee");
  await coffee.locator("kbd").getByText("Ctrl+Alt+Shift+C", { exact: true }).waitFor();
  await coffee.scrollIntoViewIfNeeded();
  await shot("coffee", coffee);
  await coffee.getByRole("button", { name: /^Mudar a tecla/ }).click();
  const shortcuts = page.locator(".shortcuts-settings");
  await shortcuts.getByRole("button", { name: "Hora do Café: Ctrl+Alt+Shift+C" }).waitFor();
  assert.equal(await shortcuts.locator(".pref").count(), 1);
  await shortcuts.getByText("Esconde e mostra tudo do Manter acordado").waitFor();
  await page.getByRole("button", { name: "Voltar", exact: true }).click();
  await coffee.waitFor();

  await coffee.getByRole("button", { name: "Esconder agora", exact: true }).click();
  // Its own page is gone: Settings falls back to General, with no key for it in the list or in the title bar.
  await page.locator(".settings-nav [aria-current=page]").getByText("Geral", { exact: true }).waitFor();
  assert.equal(await page.locator(".awake-btn").count(), 0);
  assert.equal(await page.locator(".settings-nav").getByRole("button", { name: "Manter acordado" }).count(), 0);
  const hidden = await page.evaluate(() => window.api.getAwake());
  assert.equal(hidden.settings.hidden, true);
  // What was on keeps working.
  assert.equal(hidden.state.active, true);
  assert.equal(hidden.settings.manual.mode, "on");

  // No page of the window shows or names it, in text, labels or tips.
  for (const name of ["Geral", "Telas", "Atalhos", "Sincronização", "Teclado e mouse", "Área de transferência"]) {
    await openSettings(page, name);
    assert.equal(await hasAwake(), false, name);
  }
  await openSettings(page, "Atalhos");
  await shortcuts.getByRole("button", { name: "Hora do Café: Ctrl+Alt+Shift+C" }).waitFor();
  assert.equal(await shortcuts.getByText("Esconde e mostra").count(), 0);
  // The app's five actions that are left (Keep awake's own is out) and the one profile that sets a monitor.
  assert.equal(await shortcuts.locator(".pref").count(), 6);
  await shortcuts.getByRole("searchbox", { name: "Buscar atalho" }).fill("acordado");
  await shortcuts.getByText("Nenhum atalho com “acordado”.").waitFor();
  await shortcuts.getByRole("searchbox", { name: "Buscar atalho" }).fill("");
  await shot("coffee-hidden");
  for (const index of [0, 1, 2]) {
    await page.locator(".tab").nth(index).click();
    await page.locator(".tab[aria-current=page]").waitFor();
    assert.equal(await hasAwake(), false, `tab ${index}`);
  }
  // The profile that only sets Keep awake is out of the lists, and still saved.
  await page.locator(".tab").nth(1).click();
  await page.locator(".profile").filter({ hasText: "Studio QA" }).waitFor();
  assert.equal(await page.locator(".profile").filter({ hasText: "Reunião" }).count(), 0);
  assert.ok((await page.evaluate(() => window.api.listProfiles())).profiles.some((item) => item.id === "only-awake"));
  // About leaves it out of what the app changes.
  await page.locator(".bar-tools").getByRole("button", { name: "Sobre o DeskSwitch", exact: true }).click();
  await page.locator("dialog[open]").waitFor();
  assert.equal(await hasAwake(), false, "about");
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({ state: "detached" });
  // A step of the history that led to its page shows General instead.
  await page.getByRole("button", { name: "Voltar", exact: true }).click();

  // The key shows everything again.
  await page.evaluate(() => window.api.updateAwake({ hidden: false }));
  await page.locator(".awake-btn[data-active]").waitFor();
  await page.locator(".tab").nth(1).click();
  await page.locator(".profile").filter({ hasText: "Reunião" }).waitFor();
  await page.evaluate(() => window.api.removeProfile("only-awake"));
  await page.evaluate(() => window.api.setAwake({ mode: "off" }, false));
  await page.locator(".awake-btn:not([data-active])").waitFor();
  await openSettings(page, "Manter acordado");
  await page.locator(".awake-settings").waitFor();
}
