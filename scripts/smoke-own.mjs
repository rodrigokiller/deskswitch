import assert from "node:assert/strict";

// Inputs the owner declares for a monitor whose own list contradicts what it reads (the fixture advertises VGA and DVI
// and answers 0x06). Declared from the reading and by a typed code, they become the monitor's keys, a switch among them
// goes through and is confirmed, and going back to the monitor's list brings the contradiction back. Fixture only.
export async function testOwnInputs(page, capture) {
  await page.locator(".tab").nth(0).click();
  await page.locator(".rail button").nth(1).click();
  const inspector = page.locator(".side .inspector");
  const tile = page.locator(".tile").nth(1);
  const pencil = inspector.getByRole("button", { name: /^(Entradas deste monitor|This monitor's inputs)$/ });
  await pencil.click();
  const editor = inspector.locator("form.own");
  // The monitor's own list is shown set aside, and what it reads now is offered with its code.
  assert.deepEqual(await editor.locator(".own-said .key").allTextContents(), ["VGA 1", "DVI 1"]);
  await editor.getByText(/\(0x06\)/).waitFor();
  const save = editor.getByRole("button", { name: /^(Salvar entradas|Save inputs)$/ });
  assert.equal(await save.isDisabled(), true);
  await editor.getByRole("button", { name: /^(Adicionar a entrada atual|Add the current input)/ }).click();
  const names = editor.locator(".own-row input");
  assert.match(await names.nth(0).inputValue(), /^(Entrada|Input) 0x06$/);
  await names.nth(0).fill("DisplayPort");
  // A typed code: refused when it is not one, then taken.
  const code = editor.getByRole("textbox", { name: /^(Código da entrada|Input code)/ });
  await code.fill("zz");
  await editor.getByRole("button", { name: /^(Adicionar|Add)$/ }).click();
  await editor
    .getByRole("alert")
    .getByText(/01 a FF|01 to FF/)
    .waitFor();
  await code.fill("1b");
  await code.press("Enter");
  await names.nth(1).fill("USB-C");
  assert.deepEqual(await editor.locator(".own-code").allTextContents(), ["0x06", "0x1B"]);
  await editor
    .locator(".own-row")
    .nth(0)
    .getByText(/^(Lida aqui agora|Read here now)$/)
    .waitFor();
  await editor
    .locator(".own-row")
    .nth(1)
    .getByText(/^(Digitada, nunca lida aqui|Typed, never read here)$/)
    .waitFor();
  // Two inputs cannot share a name.
  await names.nth(1).fill("displayport");
  await save.click();
  await editor
    .getByRole("alert")
    .getByText(/sem repetir|none repeated/)
    .waitFor();
  await names.nth(1).fill("USB-C");
  await capture("own-inputs");
  await save.click();
  await editor.waitFor({ state: "detached" });

  // The keys follow the owner's inputs, here and on the map; the typed one stays dashed until it is read.
  const keys = inspector.locator(".keys").first().locator(".key");
  await keys.first().waitFor();
  assert.deepEqual(await keys.allTextContents(), ["DisplayPort", "USB-C"]);
  assert.equal(await keys.nth(0).getAttribute("data-current"), "true");
  assert.equal(await keys.nth(1).getAttribute("data-manual"), "true");
  // On the map, where room is short, DisplayPort is written DP, as in the app's own names.
  assert.deepEqual(await tile.locator(".tile-keys .key").allTextContents(), ["DP", "USB-C"]);
  await inspector.locator(".readout-value").getByText("DisplayPort", { exact: true }).waitFor();
  await inspector.locator(".readout-main").getByText("0x06", { exact: true }).waitFor();
  assert.equal(await inspector.locator(".notice.warn").count(), 0);
  await capture("own-inputs-saved");

  // An input outside the declared ones is not sent; one among them is, and reading again confirms it.
  assert.equal(await page.evaluate(() => window.api.switchInput("fixture:primary", "Panel 24", 1)), "unsupportedInput");
  await keys.nth(1).click();
  await inspector
    .locator(".switch-line")
    .getByText(/confirmada pela leitura|confirmed by/i)
    .waitFor({ timeout: 30000 });
  await inspector.locator(".keys .key[data-current]").getByText("USB-C", { exact: true }).waitFor();
  // Read on the monitor now, the typed input is no longer dashed.
  await page.waitForFunction(() => !document.querySelector(".side .inspector .keys .key[data-manual]"), null, { timeout: 15000 });
  assert.equal((await page.evaluate(() => window.api.getKnownDisplays())).find((item) => item.target.id === "fixture:primary").input, 27);

  // The editor tells how each input is known; going back to the monitor's list brings the contradiction back.
  await pencil.click();
  await editor
    .locator(".own-row")
    .nth(1)
    .getByText(/^(Lida aqui agora|Read here now)$/)
    .waitFor();
  await editor
    .locator(".own-row")
    .nth(0)
    .getByText(/^(Lida aqui em|Read here on) \d\d\/\d\d$/)
    .waitFor();
  await editor.getByRole("button", { name: /^(Voltar à lista do monitor|Go back to the monitor's list)$/ }).click();
  await editor.waitFor({ state: "detached" });
  await tile.getByText(/Entradas não identificadas|Inputs not identified/).waitFor();
  assert.equal(await page.evaluate(() => window.api.switchInput("fixture:primary", "Panel 24", 27)), "inputConflict");
}
