import assert from "node:assert/strict";

// The first-use guide (DESKSWITCH_TEST_FIRST_USE=1). The suite's two themes share one data folder: the first run finds
// a computer that never opened the app, so the guide comes with the window; the second finds it closed once already,
// and opens it from Sobre. Either way the guide only reads: what each monitor answered, then two optional steps.
export async function testFirstUse(page, capture, firstRun) {
  const guide = page.locator("dialog.about-window.wide");
  const sobre = async () => {
    await page.getByRole("button", { name: /^(Sobre o DeskSwitch|About DeskSwitch)$/ }).click();
    await page
      .locator("dialog.about-window")
      .getByRole("button", { name: /^(Primeiro uso|First use)$/ })
      .click();
    await guide.waitFor();
  };
  if (firstRun) {
    await guide.waitFor();
    assert.equal((await page.evaluate(() => window.api.getPreferences())).firstUse, true);
    assert.equal(await guide.evaluate((node) => node.matches(":modal")), true);
    // Esc closes it for good on this computer.
    await page.keyboard.press("Escape");
    await guide.waitFor({ state: "detached" });
    await page.waitForFunction(() => window.api.getPreferences().then((view) => view.firstUse === false));
  } else {
    // Closed once on this computer: the window opens without it.
    await page.locator(".tile").nth(3).waitFor();
    assert.equal(await guide.count(), 0);
    assert.equal((await page.evaluate(() => window.api.getPreferences())).firstUse, false);
  }
  // The language is fixed only now (the guide was over the window), so labels and captures do not depend on the machine.
  await page.locator(".tab").nth(3).click();
  await page.getByRole("button", { name: "Português do Brasil" }).click();
  await page.locator(".tab[aria-current=page]").getByText("Configurações", { exact: true }).waitFor();
  await page.locator(".tab").nth(0).click();
  // Sobre keeps the way in. Only one plate at a time: the guide is not over Sobre.
  await sobre();
  assert.equal(await page.locator("dialog.about-window").count(), 1);
  await guide.getByText(/^(Primeiro uso|First use)$/).waitFor();
  const rows = guide.locator(".first-row");
  // Four monitors of the stand-in desk: three answer with their inputs, one stays silent and says what to do.
  await rows.nth(3).locator('.state[data-state="confirmed"]').waitFor();
  assert.equal(await rows.count(), 4);
  assert.deepEqual(await rows.nth(0).locator(".state b").allTextContents(), ["DP 1", "HDMI 1", "HDMI 2"]);
  assert.match(await rows.nth(0).locator(".state").innerText(), /^(Responde\. Entradas:|Answers\. Inputs:)/);
  assert.deepEqual(await rows.nth(3).locator(".state b").allTextContents(), ["DP 1", "DP 2", "HDMI 1"]);
  const silent = rows.nth(2);
  await silent
    .locator('.state[data-state="error"]')
    .getByText(/DDC\/CI/)
    .waitFor();
  assert.equal(await guide.locator(".first-row .btn").count(), 1);
  // Reading again asks only that monitor, and it is still silent.
  const again = silent.getByRole("button", { name: /^(Ler de novo|Read again)$/ });
  await again.click();
  await silent.locator('.state[data-state="error"]').waitFor();
  await page.waitForFunction(() => document.querySelector("dialog.about-window.wide .first-row .btn")?.disabled === false);
  assert.equal(await guide.locator(".first-head small").count(), 2);
  await capture("first-use");
  // A click that starts and ends on the backdrop closes it, as it does Sobre.
  await page.mouse.click(8, 300);
  await guide.waitFor({ state: "detached" });

  // "Name them" leads to the monitor panel with the form for every input open on the first monitor that has keys.
  await sobre();
  await guide.getByRole("button", { name: /^(Dar nomes|Name them)$/ }).click();
  await guide.waitFor({ state: "detached" });
  await page
    .locator('.tab[aria-current="page"]')
    .getByText(/^(Monitores|Monitors)$/)
    .waitFor();
  const form = page.locator(".side .inspector form.rename");
  await form.waitFor();
  assert.equal(await form.locator("input.field").count(), 3);
  assert.equal(await page.locator('.rail button[aria-pressed="true"]').count(), 1);
  await form.getByRole("button", { name: /^(Cancelar|Cancel)$/ }).click();
  // Asked once: choosing another monitor and coming back does not open the form again.
  await page.locator(".rail button").nth(3).click();
  await page.locator(".rail button").nth(0).click();
  await page
    .locator(".side .inspector")
    .getByRole("button", { name: /^(Editar todas as entradas|Edit every input)$/ })
    .waitFor();
  assert.equal(await page.locator(".side .inspector form.rename").count(), 0);

  // "Open Sync" leads to that page of the settings.
  await sobre();
  await guide.getByRole("button", { name: /^(Abrir Sincronização|Open Sync)$/ }).click();
  await guide.waitFor({ state: "detached" });
  await page
    .locator('.settings-nav [aria-current="page"]')
    .getByText(/^(Sincronização|Sync)$/)
    .waitFor();

  // A narrow window: the answers go under the names and nothing is cut.
  await page.setViewportSize({ width: 520, height: 760 });
  await sobre();
  assert.ok(await guide.evaluate((node) => node.scrollWidth <= node.clientWidth));
  await capture("first-use-narrow");
  await guide.getByRole("button", { name: /^(Começar a usar|Start using it)$/ }).click();
  await guide.waitFor({ state: "detached" });
}
