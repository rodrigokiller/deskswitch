import assert from "node:assert/strict";
import { openMore } from "./smoke-settings.mjs";

// Keep awake in a test instance: the power request is simulated (nothing reaches Windows), the power source says a
// charged battery on AC, and obs64.exe "runs". Set hours are tested all day long, whatever the clock says. The test
// leaves the settings as it found them.
export async function testAwake(page, shot) {
  const latch = page.locator(".awake-btn");
  assert.equal(await latch.getAttribute("data-active"), null);
  await latch.click();
  const panel = page.getByRole("dialog", { name: "Manter acordado" });
  await panel.getByText("Repouso normal do Windows").waitFor();
  // The panel hangs from the title bar, which is the window's drag area, and the drag area is inherited: unless the
  // panel opts out, Windows takes every real click on it as a drag of the window. A scripted click does not notice,
  // so the style itself is checked, for the panel and for every control in the bar.
  const dragged = await page.evaluate(() =>
    [...document.querySelectorAll(".bar button, .bar input, .bar select, .bar a, .bar [role=dialog]")]
      .filter((element) => getComputedStyle(element).getPropertyValue("-webkit-app-region") !== "no-drag")
      .map((element) => `${element.tagName.toLowerCase()}.${element.className}`),
  );
  assert.deepEqual(dragged, []);
  await panel.getByRole("button", { name: "1 h", exact: true }).click();
  await page.locator(".awake-btn[data-active]").waitFor();
  await panel.getByText(/^Acordado até \d\d:\d\d$/).waitFor();
  const view = await page.evaluate(() => window.api.getAwake());
  assert.equal(view.state.active, true);
  assert.ok(Math.abs(view.state.until - Date.now() - 3_600_000) < 60_000);
  assert.match(await latch.innerText(), /^\d\d:\d\d$/);
  await shot("awake-panel", panel);
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
  await latch.click();
  await panel.getByRole("button", { name: "Desligado", exact: true }).click();
  await panel.getByText("Repouso normal do Windows").waitFor();

  // Options: a watched program keeps it awake by itself while it runs.
  await panel.getByRole("button", { name: /^Opções/ }).click();
  const section = page.locator(".awake-settings");
  await section.waitFor();
  // Closed, More options says how each option inside stands; the triggers and the guards are set inside it.
  await section.locator(".more-row").getByText("Automático: nada", { exact: true }).waitFor();
  await shot("awake-closed", section);
  await openMore(page, ".awake-settings");
  await section.getByRole("group", { name: "Enquanto um programa estiver aberto" }).getByRole("button", { name: "Sim", exact: true }).click();
  await section.getByRole("combobox", { name: "programa.exe" }).fill("OBS64");
  await section.getByRole("button", { name: "Adicionar", exact: true }).click();
  await section.locator(".chip[data-on]").getByText("obs64.exe", { exact: true }).waitFor();
  await section.getByText("Acordado enquanto obs64.exe estiver aberto").waitFor();
  await page.locator(".awake-btn[data-active]").waitFor();
  await section.getByRole("group", { name: "Parar com bateria abaixo de 20%" }).waitFor();
  await assert.rejects(page.evaluate(() => window.api.updateAwake({ programs: ["..\\\\evil.exe"] })));
  await shot("awake-settings", section);

  await section.getByRole("button", { name: "Remover obs64.exe" }).click();
  await section.getByRole("group", { name: "Enquanto um programa estiver aberto" }).getByRole("button", { name: "Não", exact: true }).click();
  await section.getByText("Repouso normal do Windows").waitFor();
  assert.equal(await page.locator(".awake-btn[data-active]").count(), 0);

  // Set hours: every day, all day, so the test does not depend on the clock.
  const hours = section.getByRole("group", { name: "Em horários marcados" });
  await hours.getByRole("button", { name: "Sim", exact: true }).click();
  const days = section.getByRole("group", { name: "Dias da semana" });
  await days.locator("button[aria-pressed=true]").nth(4).waitFor();
  assert.equal(await days.locator("button[aria-pressed=true]").count(), 5);
  for (const day of ["Sábado", "Domingo"]) await days.getByRole("button", { name: day, exact: true }).click();
  await days.locator("button[aria-pressed=true]").nth(6).waitFor();
  await section.getByLabel("Das", { exact: true }).fill("00:00");
  await section.getByLabel("às", { exact: true }).fill("00:00");
  await section.getByText("O dia inteiro.").waitFor();
  await section.getByText(/^No horário agora, até \d\d:\d\d\.$/).waitFor();
  await page.locator(".awake-btn[data-active]").waitFor();
  const scheduled = await page.evaluate(() => window.api.getAwake());
  assert.deepEqual(scheduled.settings.schedule, { days: [0, 1, 2, 3, 4, 5, 6], from: 0, to: 0 });
  assert.deepEqual(scheduled.state.reasons, ["schedule"]);
  await assert.rejects(page.evaluate(() => window.api.updateAwake({ schedule: { days: [9], from: 0, to: 0 } })));
  await shot("awake-schedule", section);
  await hours.getByRole("button", { name: "Não", exact: true }).click();
  await section.getByText("Repouso normal do Windows").waitFor();
  await page.evaluate(() => window.api.updateAwake({ schedule: { days: [1, 2, 3, 4, 5], from: 540, to: 1080 } }));

  // A profile that only keeps this computer awake: saved from the editor, applied from the list, reported per computer.
  await page.locator(".tab").nth(1).click();
  await page.getByRole("button", { name: "Criar perfil", exact: true }).click();
  const bench = page.locator(".bench");
  await bench.locator(".editor-name input").fill("Acordado");
  const here = bench.locator(".editor-awake .assign").filter({ hasText: "Este computador" });
  await here.getByText("30 min", { exact: true }).click();
  await bench.getByText("Pareie outro computador em Configurações → Sincronização para incluí-lo aqui.").waitFor();
  await shot("profile-awake", bench.locator(".editor-awake"));
  // On its own clock: weekdays at 22:30, off by default.
  const clock = bench.locator(".editor-schedule");
  await clock.getByRole("group", { name: "Aplicar sozinho" }).getByRole("button", { name: "Sim", exact: true }).click();
  const profileDays = clock.getByRole("group", { name: "Dias em que o perfil se aplica" });
  for (const day of ["Sábado", "Domingo"]) await profileDays.getByRole("button", { name: day, exact: true }).click();
  await clock.getByLabel("Às", { exact: true }).fill("22:30");
  await shot("profile-schedule", clock);
  await bench.getByRole("button", { name: "Salvar perfil", exact: true }).click();
  const saved = page.locator(".profile").filter({ hasText: "Acordado" });
  await saved.locator(".awake-chip").getByText("30 min", { exact: true }).waitFor();
  const stored = (await page.evaluate(() => window.api.listProfiles())).profiles.find((item) => item.name === "Acordado");
  assert.deepEqual(stored.awake, [{ computer: "this", mode: 30 }]);
  assert.deepEqual(stored.schedule, { days: [1, 2, 3, 4, 5], at: 22 * 60 + 30 });
  await saved.locator(".schedule-chip").getByText("Dias úteis 22:30", { exact: true }).waitFor();
  await saved.getByRole("button", { name: "Aplicar perfil: Acordado" }).click();
  await page.locator(".results .result-row").filter({ hasText: "Este computador" }).getByText("Aplicado", { exact: true }).waitFor();
  await page.locator(".awake-btn[data-active]").waitFor();
  assert.equal((await page.evaluate(() => window.api.getAwake())).settings.manual.mode, "until");
  // Only what this profile did: no rows left from the profile applied before it.
  assert.equal(await page.locator(".results .result-row").count(), 1);
  await shot("profile-awake-result", page.locator(".profiles"));
  await page.evaluate(() => window.api.setAwake({ mode: "off" }, false));
  await page.locator(".awake-btn:not([data-active])").waitFor();
  await saved.getByRole("button", { name: "Excluir", exact: true }).click();
  await saved.locator(".btn.danger").click();
  await saved.waitFor({ state: "detached" });
}
