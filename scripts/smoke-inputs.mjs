import assert from "node:assert/strict";
import { openSettings } from "./smoke-settings.mjs";

const idle = (page) => page.waitForFunction(() => document.querySelector(".bar-tools .icon-btn")?.disabled === false);

// The bench Samsung, as the stand-in desk lists it: the first listing gives it its three proven inputs as declared
// inputs, so it has DP, USB-C and HDMI keys although its list advertises other codes. A key switches it, and so does a
// profile, by the same path as any monitor with declared inputs.
export async function testProvenSamsung(page, capture) {
  const inspector = page.locator(".side .inspector");
  const tile = page.locator(".tile").nth(0);
  await page.locator(".rail button").nth(0).click();
  await inspector.locator(".readout-value").getByText("USB-C", { exact: true }).waitFor();
  assert.deepEqual(await tile.locator("button.key").allTextContents(), ["DP", "USB-C", "HDMI"]);
  assert.equal(await page.getByText(/Entradas não identificadas|Inputs not identified|Troca desativada|esses códigos a portas/).count(), 0);
  assert.equal(await page.getByText(/firmware/).count(), 0);
  assert.equal(await inspector.getByRole("button", { name: /USB-C$/ }).isDisabled(), true);
  const given = (await page.evaluate(() => window.api.listDisplays())).find((target) => target.id === "fixture:portrait").own;
  assert.equal(given.replace, true);
  assert.deepEqual(
    given.inputs.map((input) => [input.code, input.label, typeof input.seenAt]),
    [
      [15, "DisplayPort", "number"],
      [27, "USB-C", "number"],
      [5, "HDMI", "number"],
    ],
  );
  // Proven already: no key is dashed as typed and never read, and the panel says whose inputs these are.
  assert.equal(await inspector.locator("button.key[data-manual]").count(), 0);
  await inspector.getByText(/^(Entradas definidas por você\.|Inputs declared by you\.)$/).waitFor();
  // What its own list advertises is not among them: nothing is sent there.
  assert.equal(await page.evaluate(() => window.api.switchInput("fixture:portrait", "LS27A600U", 1)), "unsupportedInput");
  // They are the owner's now: the pencil opens them like any other declared inputs.
  await inspector.getByRole("button", { name: /^(Entradas deste monitor|This monitor's inputs)$/ }).click();
  const editor = inspector.locator("form.own");
  await editor.waitFor();
  assert.equal(await editor.locator(".own-row").count(), 3);
  await inspector.getByRole("button", { name: /^(Entradas deste monitor|This monitor's inputs)$/ }).click();
  await editor.waitFor({ state: "detached" });
  // Whose screen it is: the pencil opens one form for both inputs, then the screen labels the confirmed one.
  // The profile is shared between runs, so the second theme finds the names already saved.
  const whose = inspector.getByRole("button", { name: /^(Editar todas as entradas|Edit every input)$/ });
  await whose.waitFor();
  const named = inspector.locator(".computer-row .computer-name");
  if ((await named.allTextContents()).join() !== "Notebook,Desktop") {
    await whose.click();
    await inspector.getByLabel("DisplayPort", { exact: true }).fill("Desktop");
    await inspector.getByLabel("USB-C", { exact: true }).fill("Notebook");
    await inspector.getByRole("button", { name: /^(Salvar|Save)$/ }).click();
  }
  await tile.locator(".tile-pc").getByText("Notebook", { exact: true }).waitFor();
  await inspector.locator(".readout-pc").getByText("Notebook", { exact: true }).waitFor();
  // The input on screen comes first in the list.
  assert.deepEqual(await named.allTextContents(), ["Notebook", "Desktop"]);
  // Neither name is a computer of the Sync here: the list says they are only labels.
  assert.deepEqual(await inspector.locator(".computer-row .computer-kind").allTextContents(), ["só etiqueta", "só etiqueta"]);
  // The portrait screen shares only its right edge, with the primary one.
  assert.equal(await inspector.locator(".crossing").count(), 1);
  await inspector
    .locator(".crossing")
    .getByText(/Direita|Right/)
    .waitFor();
  assert.equal(await page.locator(".crossing-line").count(), 1);
  await capture("samsung");
  await inspector.getByRole("button", { name: /DisplayPort$/ }).click();
  await inspector
    .locator(".switch-line")
    .getByText(/Troca confirmada pela leitura|Switch confirmed by readback/)
    .waitFor();
  await inspector.locator(".readout-value").getByText("DisplayPort", { exact: true }).waitFor();
  assert.equal(await tile.locator("button.key[data-current]").textContent(), "DP");
  await tile.locator(".tile-pc").getByText("Desktop", { exact: true }).waitFor();
  await idle(page);
  // A profile offers the same proven inputs, by the names of the keys, and switches by the same path.
  await page.locator(".tab").nth(1).click();
  await page.getByRole("button", { name: "Criar perfil", exact: true }).click();
  const bench = page.locator(".bench");
  const samsungRow = bench.locator(".assign").filter({ hasText: "USB-C" });
  assert.deepEqual(await samsungRow.locator("label.key:not(.skip)").allTextContents(), ["DP", "USB-C", "HDMI"]);
  assert.equal(await samsungRow.locator("fieldset.keys:disabled").count(), 0);
  await bench.locator(".editor-name input").fill("Samsung no notebook");
  await samsungRow.locator("label.key").filter({ hasText: "USB-C" }).click();
  await bench.getByRole("button", { name: "Salvar perfil", exact: true }).click();
  const saved = page.locator(".profile").filter({ hasText: "Samsung no notebook" });
  await saved.locator(".chip b").getByText("USB-C", { exact: true }).waitFor();
  await capture("profile-samsung");
  await saved.getByRole("button", { name: "Aplicar perfil: Samsung no notebook" }).click();
  await page.locator(".results .result-row").filter({ hasText: "USB-C" }).getByText("Troca confirmada pela leitura").waitFor({ timeout: 30000 });
  await saved.getByRole("button", { name: "Excluir", exact: true }).click();
  await saved.locator(".btn.danger").click();
  await saved.waitFor({ state: "detached" });
  // Back on DisplayPort by its key, as the steps that follow expect.
  await page.locator(".tab").nth(0).click();
  await page.locator(".rail button").nth(0).click();
  await tile.locator("button.key[data-current]").getByText("USB-C", { exact: true }).waitFor();
  await idle(page);
  await inspector.getByRole("button", { name: /DisplayPort$/ }).click();
  await inspector.locator(".readout-value").getByText("DisplayPort", { exact: true }).waitFor({ timeout: 30000 });
  await idle(page);
  // HDMI, the third proven input: there by its key and back, each confirmed by the reading.
  await inspector.getByRole("button", { name: /HDMI$/ }).click();
  await inspector.locator(".readout-value").getByText("HDMI", { exact: true }).waitFor({ timeout: 30000 });
  assert.equal(await tile.locator("button.key[data-current]").textContent(), "HDMI");
  await idle(page);
  await inspector.getByRole("button", { name: /DisplayPort$/ }).click();
  await inspector.locator(".readout-value").getByText("DisplayPort", { exact: true }).waitFor({ timeout: 30000 });
  await idle(page);
  // From the primary screen, the crossing to the left now leads to the desktop shown on the Samsung.
  await page.locator(".rail button").nth(1).click();
  await inspector
    .locator(".crossing")
    .filter({ hasText: /Esquerda|Left/ })
    .getByText("Desktop", { exact: true })
    .waitFor();
}

// Saved port lists: the first opening reads them in the background, later ones show the keys at once. A full read renews the list.
export async function testPortCache(page) {
  const inspector = page.locator(".side .inspector");
  const listed = async () => (await page.evaluate(() => window.api.listDisplays())).find((target) => target.id === "fixture:primary");
  const saved = (await listed()).cachedPorts;
  const hdmi = inspector.getByRole("button", { name: /HDMI 1$/ });
  await hdmi.waitFor();
  assert.equal(await hdmi.getAttribute("aria-pressed"), "true");
  assert.equal(await inspector.locator(".keys[data-stale]").count(), 0);
  // The background queue reaches every monitor, the last one included.
  await page.locator(".tile").nth(3).locator("button.key").first().waitFor();
  await page.locator(".tab").nth(2).click();
  await inspector.getByText(/Lista lida em|Port list read on/).waitFor();
  if (saved) {
    await inspector.getByRole("button", { name: /Ler diagnóstico DDC\/CI|Read DDC\/CI diagnostics/ }).click();
    await page.waitForFunction(async (old) => (await window.api.listDisplays()).find((target) => target.id === "fixture:primary")?.cachedPorts?.at > old, saved.at);
  } else assert.ok((await listed()).cachedPorts);
  await page.locator(".tab").nth(0).click();
}

// The monitor reports a code outside its own list, or no usable code at all: no port names and no keys.
export async function testUnmappedInputs(page, scenario, capture) {
  const cold = scenario === "input-unverified";
  const index = cold ? 0 : 1;
  const target = cold ? ["fixture:portrait", "Studio 27"] : ["fixture:primary", "Panel 24"];
  const inspector = page.locator(".side .inspector");
  const tile = page.locator(".tile").nth(index);
  await page.locator(".rail button").nth(index).click();
  await inspector
    .locator(".readout-value")
    .getByText(cold ? /^(Desconhecido|Unknown)$/ : /Fonte não identificada|Source unidentified/)
    .waitFor();
  await tile.getByText(/Entradas não identificadas|Inputs not identified/).waitFor();
  const reason = cold ? /Troca desativada até|Switching is disabled until/ : /esses códigos a portas|mapped to ports/;
  await inspector.getByText(reason).waitFor();
  for (const area of [inspector, tile]) {
    assert.equal(await area.locator("button.key").count(), 0);
    assert.equal(await area.getByText(/VGA 1|DVI 1/).count(), 0);
  }
  const other = page.locator(".tile").nth(cold ? 1 : 0);
  assert.ok(await other.getByRole("button", { name: /DisplayPort 1$/ }).isEnabled());
  assert.equal(await page.evaluate(([id, name]) => window.api.switchInput(id, name, 1), target), cold ? "inputUnverified" : "inputConflict");
  if (cold) {
    await inspector.locator(".readout").getByText("DisplayPort", { exact: true }).waitFor();
    await inspector.getByText(/VCP 0x60\.$/).waitFor();
  } else {
    await inspector.getByText(/VCP 0x06$/).waitFor();
  }
  await capture(cold ? "unverified-input" : "unmapped-input");
  await page.locator(".tab").nth(2).click();
  await page.locator(".side .inspector .keys").getByText("VCP 0x01", { exact: true }).waitFor();
  assert.deepEqual(await page.locator(".side .inspector .keys .key").allTextContents(), ["VCP 0x01", "VCP 0x03"]);
  await page.locator(".tab").nth(1).click();
  const bench = page.locator(".bench");
  await page.getByRole("button", { name: /^(Criar perfil|Create profile)$/ }).click();
  const row = bench.locator(".assign").nth(index);
  assert.deepEqual((await row.locator("label.key:not(.skip)").allTextContents()).slice(0, 2), ["0x01", "0x03"]);
  assert.ok(await row.locator("input[type=radio]:not([value=''])").evaluateAll((items) => items.every((item) => item.matches(":disabled"))));
  await bench.getByRole("button", { name: /^(Cancelar|Cancel)$/ }).click();
  await page.getByRole("button", { name: /^(Aplicar perfil|Apply profile): Studio QA$/ }).click();
  await page.locator(".results").getByText(reason).waitFor();
  if (cold) {
    await page.locator(".tab").first().click();
    // A blocked profile switch reads nothing back; a manual refresh brings the monitor out of the unverified state.
    await page.locator(".bar-tools .icon-btn").first().click();
    await inspector.locator(".readout-value").getByText("HDMI 1", { exact: true }).waitFor();
    await idle(page);
    assert.ok(await tile.getByRole("button", { name: /DisplayPort 1$/ }).isEnabled());
    assert.equal(await page.evaluate(([id, name]) => window.api.switchInput(id, name, 17), target), "alreadyActive");
  }
}

export async function testCodeWithoutPorts(page) {
  const inspector = page.locator(".side .inspector");
  await page.locator(".rail button").first().click();
  await inspector
    .locator(".readout-value")
    .getByText(/Fonte não identificada|Source unidentified/)
    .waitFor();
  await inspector.getByText(/VCP 0x06$/).waitFor();
  await inspector.getByText(/Não foi possível ler a lista de entradas|Could not read the input list/).waitFor();
  await page
    .locator(".tile")
    .first()
    .getByText(/Entradas não identificadas|Inputs not identified/)
    .waitFor();
  assert.equal(await inspector.locator("button.key").count(), 0);
  assert.equal(await page.evaluate(() => window.api.switchInput("fixture:portrait", "Studio 27", 15)), "inputUnverified");
  await page.locator(".tab").nth(2).click();
  await page
    .locator(".side .inspector")
    .getByText(/^(Leitura recebida|Readback received)$/)
    .waitFor();
}

// Computers on screens: two-line keys with the computer first, and unnamed inputs collapsed behind +N.
// Runs after testProvenSamsung, with the Samsung on DP (Desktop) and USB-C (Notebook) named. Restores the defaults.
export async function testComputerDisplay(page, capture) {
  const settings = async (group, option) => {
    await openSettings(page, "Telas");
    await page.getByRole("group", { name: group, exact: true }).getByRole("button", { name: option, exact: true }).click();
    await page.locator(".tab").nth(0).click();
  };
  const samsung = page.locator(".tile").nth(0);
  const primary = page.locator(".tile").nth(1);
  const inspector = page.locator(".side .inspector");
  await settings("O que mostrar", "Os dois");
  await samsung.locator(".tile-input").getByText("Desktop", { exact: true }).waitFor();
  assert.equal(await samsung.locator(".tile-pc").textContent(), "DP");
  // HDMI has no computer named: its key keeps the port's own name, with nothing under it.
  assert.deepEqual(await samsung.locator(".key-main").allTextContents(), ["Desktop", "Notebook", "HDMI"]);
  assert.deepEqual(await samsung.locator(".key-sub").allTextContents(), ["DP", "USB-C", ""]);
  // Name one input of the primary screen: its keys grow together and the unnamed ones can collapse.
  await page.locator(".rail button").nth(1).click();
  // It shows an input with no computer on a desk that uses names: it asks whose it is, on its face and in the panel.
  const whose = inspector.getByRole("button", { name: /^(Editar todas as entradas|Edit every input)$/ });
  await whose.waitFor();
  const ask = inspector.locator(".ask");
  await ask.getByText("Qual computador está nesta tela agora?", { exact: true }).waitFor();
  const asks = primary.getByRole("button", { name: "De quem é?", exact: true });
  await asks.waitFor();
  if (!(await inspector.locator(".computer-row .computer-name").allTextContents()).includes("Notebook")) {
    await whose.click();
    await inspector.getByLabel("HDMI 2", { exact: true }).fill("Notebook");
    await inspector.getByRole("button", { name: /^(Salvar|Save)$/ }).click();
  }
  await primary.locator(".key-main").getByText("Notebook", { exact: true }).waitFor();
  assert.equal(await primary.locator(".tile-keys[data-tall] button.key:not(.more)").count(), 3);
  // The two inputs still without a computer carry the amber dot; the named one does not.
  assert.equal(await primary.locator(".tile-keys button.key[data-unnamed]").count(), 2);
  assert.equal(await primary.locator('.tile-keys button.key[data-unnamed][title*="Sem computador associado"]').count(), 2);
  await settings("Entradas sem computador", "Recolher");
  // HDMI 1 is the current input, so it stays; DP 1 waits behind +1.
  assert.deepEqual(await primary.locator(".key-main").allTextContents(), ["HDMI 1", "Notebook"]);
  await primary.getByRole("button", { name: /Mostrar entradas sem computador: 1$/ }).waitFor();
  await capture("computer-display");
  await primary.getByRole("button", { name: /Mostrar entradas sem computador: 1$/ }).click();
  assert.equal(await primary.locator(".key-main").count(), 3);
  await settings("Entradas sem computador", "Mostrar");
  await settings("O que mostrar", "Porta");
  await samsung.locator(".tile-input").getByText("DP", { exact: true }).waitFor();
  assert.equal(await samsung.locator(".key-main").count(), 0);

  // One click answers whose picture the primary screen shows now: the key writes this computer's exact name.
  await page.locator(".rail button").nth(1).click();
  const me = (await page.evaluate(() => window.api.getSyncView())).me.name;
  await asks.click();
  await ask.locator(".ask-key").first().waitFor();
  await capture("whose-ask");
  await ask.locator(".ask-key").filter({ hasText: me }).click();
  await ask.waitFor({ state: "detached" });
  await inspector.locator(".readout-pc").getByText(me, { exact: true }).waitFor();
  await primary.locator(".tile-pc").getByText(me, { exact: true }).waitFor();
  assert.equal(await asks.count(), 0);
  // Answered, the list starts with the input on screen. Change asks again, and another name is typed there.
  assert.equal(await inspector.locator(".computer-row").first().locator(".now-tag").count(), 1);
  await capture("whose-answered");
  await inspector.getByRole("button", { name: "Mudar", exact: true }).click();
  assert.equal(await ask.locator('.ask-key[aria-pressed="true"]').count(), 1);
  await ask.getByRole("button", { name: "Outro nome", exact: true }).click();
  await ask.locator("input.field").fill("Console");
  await ask.getByRole("button", { name: "Salvar", exact: true }).click();
  await inspector.locator(".readout-pc").getByText("Console", { exact: true }).waitFor();
  // Back to how it was found: the pencil clears the name, and the screen asks again.
  await whose.click();
  await inspector.getByLabel("HDMI 1", { exact: true }).fill("");
  await inspector.getByRole("button", { name: /^(Salvar|Save)$/ }).click();
  await ask.waitFor();
}
