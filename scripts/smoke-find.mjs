import assert from "node:assert/strict";
import { openMore, openSettings } from "./smoke-settings.mjs";

const focusedIn = (page, selector) => page.evaluate((inside) => !!document.activeElement?.closest(inside), selector);

// The search of Settings: an option is found by its name from any page, a result opens its page (and More options
// when it waits there) and marks the option, and what is not on its page now leads to the choice that brings it.
// The test leaves Settings on General with nothing typed.
export async function testSettingsSearch(page, shot) {
  // Keep awake's More options may have been left open by an earlier test: closed, the search has to open it.
  await openSettings(page, "Manter acordado");
  const awakeRow = page.locator(".awake-settings .more-row");
  if ((await awakeRow.getAttribute("aria-expanded")) === "true") await awakeRow.click();
  await openSettings(page, "Geral");
  const nav = page.locator(".settings-nav");
  const search = nav.getByRole("searchbox", { name: "Procurar nas configurações" });
  const results = nav.locator(".find-item");

  // Ctrl+F goes to the field. A name is found without its accent; the result says where the option lives.
  await page.locator(".settings-page").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Control+f");
  assert.equal(await search.evaluate((element) => element === document.activeElement), true);
  await page.keyboard.type("horarios");
  await nav.getByText("1 opção encontrada", { exact: true }).waitFor();
  assert.deepEqual(await results.locator(".find-name").allTextContents(), ["Em horários marcados"]);
  assert.equal(await results.locator(".find-name b").textContent(), "horários");
  assert.equal(await results.locator(".find-place").textContent(), "Manter acordado · Mais opções");
  // While something is typed, the results take the place of the list of pages.
  assert.equal(await nav.locator(".settings-group").count(), 0);
  await results.first().click();
  const marked = page.locator('.settings-page [data-find="awake-schedule"]');
  await marked.waitFor();
  assert.equal(await marked.getAttribute("data-found"), "");
  assert.equal(await awakeRow.getAttribute("aria-expanded"), "true");
  assert.equal(await results.first().getAttribute("aria-current"), "true");
  await shot("find-result");
  // The mark leaves by itself.
  await page.locator('.settings-page [data-find="awake-schedule"]:not([data-found])').waitFor({ timeout: 5000 });

  // Esc empties the field and the list of pages is back, on the page the result opened.
  await search.focus();
  await page.keyboard.press("Escape");
  assert.equal(await search.inputValue(), "");
  await nav.locator(".settings-item[aria-current=page]").getByText("Manter acordado", { exact: true }).waitFor();

  // With Keyboard and mouse off, following the screens is not on the page: the result says what brings it, and Enter
  // leads to that choice with the focus on it.
  await search.fill("seguir as telas");
  await results.first().getByText("Aparece com Enviar e receber.", { exact: true }).waitFor();
  await search.press("Enter");
  const mode = page.locator('.settings-page [data-find="input-mode"][data-found]');
  await mode.waitFor();
  assert.equal(await focusedIn(page, '[data-find="input-mode"]'), true);
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Desligado");

  // The arrows walk from the field through the results and back.
  await search.fill("computador");
  await results.nth(2).waitFor();
  assert.deepEqual((await results.locator(".find-name").allTextContents()).slice(0, 2), ["Entradas sem computador", "Ao voltar ao computador"]);
  await search.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  assert.equal(await page.evaluate(() => document.activeElement?.querySelector(".find-name")?.textContent), "Ao voltar ao computador");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  assert.equal(await search.evaluate((element) => element === document.activeElement), true);
  await shot("find-list");

  // A shortcut opens the shortcuts list searched by its name.
  await search.fill("painel");
  await results.filter({ hasText: "Abrir o painel rápido" }).click();
  const keys = page.locator(".shortcuts-settings");
  assert.equal(await keys.getByRole("searchbox", { name: "Buscar atalho" }).inputValue(), "Abrir o painel rápido");
  assert.equal(await keys.locator(".pref").count(), 1);

  // Another way for the keyboard and mouse opens on its own page.
  await search.fill("switch usb");
  await results.first().click();
  await page.locator('.usb-settings [data-find="usb"][data-found]').waitFor();
  // And an option of the first page of Keyboard and mouse leaves that page behind.
  await search.fill("historico");
  await results.first().click();
  await page.locator('.input-settings [data-find="input-history"][data-found]').waitFor();
  assert.equal(await page.locator(".usb-settings").count(), 0);

  // Nothing found says so, with what to try.
  await search.fill("brilho");
  await nav.getByText("Nenhuma opção com “brilho”.", { exact: true }).waitFor();
  assert.equal(await results.count(), 0);
  await shot("find-none");
  await nav.getByRole("button", { name: "Limpar busca", exact: true }).click();
  // The shortcuts list keeps the search the result left in it: emptied, the next test finds every row.
  await openSettings(page, "Atalhos");
  await keys.getByRole("searchbox", { name: "Buscar atalho" }).fill("");
  await openSettings(page, "Geral");
}

// Back to the default in More options: the line only shows while an option is not as it comes, it names what it puts
// back, and the same line then offers to undo. The test leaves Keep awake as it found it.
export async function testBackToDefault(page, shot) {
  await openSettings(page, "Manter acordado");
  const section = page.locator(".awake-settings");
  await openMore(page, ".awake-settings");
  const foot = section.locator(".more-foot");
  const settings = async () => (await page.evaluate(() => window.api.getAwake())).settings;
  const screen = section.getByRole("group", { name: "Tela", exact: true });
  assert.equal(await foot.count(), 0);
  await screen.getByRole("button", { name: "Pode apagar", exact: true }).click();
  await foot.getByText("Fora do padrão: Tela", { exact: true }).waitFor();
  await section.getByRole("group", { name: "Enquanto um programa estiver aberto" }).getByRole("button", { name: "Sim", exact: true }).click();
  await section.getByRole("combobox", { name: "programa.exe" }).fill("notepad");
  await section.getByRole("button", { name: "Adicionar", exact: true }).click();
  await section.getByRole("group", { name: "Só na tomada" }).getByRole("button", { name: "Sim", exact: true }).click();
  await foot.getByText("Fora do padrão: Tela, Automático, Proteções", { exact: true }).waitFor();
  await foot.scrollIntoViewIfNeeded();
  await shot("awake-reset");

  await foot.getByRole("button", { name: "Voltar ao padrão", exact: true }).click();
  await foot.getByText("Voltou ao padrão.", { exact: true }).waitFor();
  let now = await settings();
  assert.deepEqual([now.display, now.whilePrograms, now.onlyOnAC, now.batteryFloor], [true, false, false, true]);
  // The program typed stays for the next time the trigger is turned on.
  assert.deepEqual(now.programs, ["notepad.exe"]);
  assert.equal(await screen.getByRole("button", { name: "Manter ligada", exact: true }).getAttribute("aria-pressed"), "true");
  await shot("awake-reset-done");

  await foot.getByRole("button", { name: "Desfazer", exact: true }).click();
  await foot.getByText("Fora do padrão: Tela, Automático, Proteções", { exact: true }).waitFor();
  now = await settings();
  assert.deepEqual([now.display, now.whilePrograms, now.onlyOnAC], [false, true, true]);

  // Put back again; a change made afterwards ends the offer to undo, and with nothing changed the line is gone.
  await foot.getByRole("button", { name: "Voltar ao padrão", exact: true }).click();
  await foot.getByText("Voltou ao padrão.", { exact: true }).waitFor();
  await screen.getByRole("button", { name: "Pode apagar", exact: true }).click();
  await foot.getByText("Fora do padrão: Tela", { exact: true }).waitFor();
  assert.equal(await foot.getByRole("button", { name: "Desfazer", exact: true }).count(), 0);
  await screen.getByRole("button", { name: "Manter ligada", exact: true }).click();
  await foot.waitFor({ state: "detached" });
  await page.evaluate(() => window.api.updateAwake({ programs: [] }));
  await openSettings(page, "Geral");
}

// In the narrow window the search is the first key of the row of pages; while something is typed, the row becomes a
// short list under the field. The window is already narrow when this runs.
export async function testNarrowSearch(page, shot) {
  const nav = page.locator(".settings-nav");
  const search = nav.getByRole("searchbox", { name: "Procurar nas configurações" });
  await shot("settings-narrow-search");
  await search.fill("tema");
  await nav.locator(".find-item").first().waitFor();
  assert.ok(await nav.evaluate((element) => element.scrollWidth <= element.clientWidth && getComputedStyle(element).display === "grid"));
  await nav.locator(".find-item").first().click();
  await page.locator('.settings-page [data-find="theme"][data-found]').waitFor();
  await shot("find-narrow");
  await search.fill("");
  assert.ok(await nav.evaluate((element) => getComputedStyle(element).display === "flex"));
}
