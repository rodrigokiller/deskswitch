// Two DeskSwitch instances on this machine, each with its own temporary profile and fixture monitors, paired over
// loopback only (no network, no firewall prompt). The "Notebook" instance sees the portrait screen of the "Desktop"
// instance under another path, plus a screen only it reaches. Run after npm run build: node scripts/smoke-sync.mjs
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import electron from "electron";
import { openMore, openSettings } from "./smoke-settings.mjs";

const base = 42000 + Math.floor(Math.random() * 6000);
const launched = [];

async function launch(name, topology, index, theme) {
  const profile = await mkdtemp(join(tmpdir(), `deskswitch-sync-${index}-`));
  // The Desktop starts with a dozen older sessions in its history, from before this pairing: more than one page of it.
  if (index === 0) {
    const day = Date.UTC(2026, 11, 2, 12);
    const older = Array.from({ length: 12 }, (_, at) => ({
      role: at % 3 ? "sent" : "received",
      name: "Notebook",
      started: day - at * 600_000,
      ended: day - at * 600_000 + 95_000,
      end: at === 4 ? "silent" : at % 3 ? "returned" : "edge",
      moves: 400 + at * 37,
      clicks: 6 + at,
      wheels: at,
      keys: 20 + at * 3,
      lastEvent: day - at * 600_000 + 93_000,
      lastHeard: day - at * 600_000 + 94_400,
    }));
    await writeFile(join(profile, "input-diary.json"), JSON.stringify(older), "utf8");
  }
  const env = {
    ...process.env,
    DESKSWITCH_TEST_USER_DATA: profile,
    DESKSWITCH_FIXTURE: "1",
    DESKSWITCH_FIXTURE_TOPOLOGY: topology,
    DESKSWITCH_SYNC_HOST: "127.0.0.1",
    DESKSWITCH_SYNC_PORT: String(base + index),
    DESKSWITCH_SYNC_DISCOVERY_PORT: String(base + 10 + index),
    DESKSWITCH_SYNC_TARGETS: `127.0.0.1:${base + 10 + (1 - index)}`,
    DESKSWITCH_SYNC_NAME: name,
    // The Desktop's keyboard and mouse stand-in plays one scripted trip to the computer on its right.
    // The Desktop also "runs" another keyboard and mouse sharing program, by name only: its page must say so.
    ...(index === 0 ? { DESKSWITCH_TEST_INPUT: "play", DESKSWITCH_TEST_CLIP: "play", DESKSWITCH_TEST_PROGRAMS: "PowerToys.MouseWithoutBorders.exe" } : {}),
    // The Notebook's stand-in "locks" at the second click it gets: from then on it plays a password prompt.
    ...(index === 1 ? { DESKSWITCH_TEST_INPUT_LOCK: "2" } : {}),
    // Windows' services are played by a stand-in on both: on the Desktop the administrator refuses the prompt.
    ...(index === 0 ? { DESKSWITCH_TEST_LOCK_SERVICE: "decline" } : {}),
  };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_RENDERER_URL;
  const child = spawn(electron, [".", `--user-data-dir=${profile}`, "--remote-debugging-port=0"], { env, windowsHide: true });
  const side = { name, child, profile, exit: once(child, "exit"), page: null };
  launched.push(side);
  const endpoint = await new Promise((resolve, reject) => {
    let output = "";
    const read = (chunk) => {
      output = (output + chunk).slice(-16000);
      const match = output.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[\da-f-]+)\s/);
      if (match) resolve(match[1]);
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.once("exit", (code) => reject(new Error(`${name} exited (${code}): ${output}`)));
    setTimeout(() => reject(new Error(`${name}: no DevTools endpoint`)), 30000);
  });
  const browser = await chromium.connectOverCDP(endpoint);
  const context = browser.contexts()[0];
  const page = context.pages()[0] ?? (await context.waitForEvent("page", { timeout: 10000 }));
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  await page.locator(".bar").waitFor({ timeout: 20000 });
  await page.locator(".tab").nth(3).click();
  await page.getByRole("button", { name: "Português do Brasil" }).click();
  side.page = page;
  return side;
}
// Asks the page until the answer is true. waitForFunction would take a returned Promise as true at once.
async function until(page, question, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await page.evaluate(question)) return;
    await page.waitForTimeout(200);
  }
  throw new Error(`Timed out waiting for: ${question}`);
}
const shot = async (page, file) => {
  await page.waitForTimeout(250);
  await page.screenshot({ path: `validation/${file}.png` });
};

try {
  await mkdir("validation", { recursive: true });
  const [a, b] = await Promise.all([launch("Desktop", "monitors", 0, "light"), launch("Notebook", "sync-peer", 1, "dark")]);
  const syncA = a.page.locator(".sync"),
    syncB = b.page.locator(".sync");
  for (const side of [a, b]) {
    await openSettings(side.page, "Sincronização");
    await side.page.getByRole("group", { name: "Sincronização" }).getByRole("button", { name: "Ligada", exact: true }).click();
  }

  // Pairing: the same six digits on both screens, confirmed on both.
  await syncA.locator(".sync-row").filter({ hasText: "Notebook" }).getByRole("button", { name: "Parear" }).click({ timeout: 20000 });
  await Promise.all([syncA.locator(".pairing-code").waitFor(), syncB.locator(".pairing-code").waitFor()]);
  const code = await syncA.locator(".pairing-code").textContent();
  assert.match(code, /^\d{3} \d{3}$/);
  assert.equal(await syncB.locator(".pairing-code").textContent(), code);
  await b.page.locator(".status").getByText("Pedido de pareamento: Desktop").waitFor();
  await shot(b.page, "sync-pairing-dark");
  await syncA.getByRole("button", { name: "Os códigos são iguais" }).click();
  await syncA.getByText("Aguardando a confirmação no outro computador.").waitFor();
  await syncB.getByRole("button", { name: "Os códigos são iguais" }).click();
  await syncA.locator(".sync-row").filter({ hasText: "Notebook" }).getByText("Conectado").waitFor({ timeout: 20000 });
  await syncB.locator(".sync-row").filter({ hasText: "Desktop" }).getByText("Conectado").waitFor({ timeout: 20000 });
  // Each side shows the version the other runs; the same one here, so nothing marks it.
  const version = await a.page.evaluate(() => window.api.getVersion());
  const versionA = syncA.locator(".sync-row").filter({ hasText: "Notebook" }).locator(".sync-version");
  await versionA.getByText(version, { exact: true }).waitFor({ timeout: 15000 });
  assert.equal(await versionA.getAttribute("data-differs"), null);
  await shot(a.page, "sync-settings-light");

  // Keyboard and mouse before any input carries the Notebook's name and before a side is chosen: the Desktop's page
  // says there is no way across, and what is missing. Both go back to Off for the steps that follow.
  const modeOf = (side) => side.page.locator(".input-settings").getByRole("group", { name: "Neste computador" });
  await openSettings(b.page, "Teclado e mouse");
  await modeOf(b).getByRole("button", { name: "Só receber", exact: true }).click();
  await openSettings(a.page, "Teclado e mouse");
  await modeOf(a).getByRole("button", { name: "Enviar e receber", exact: true }).click();
  const noWay = a.page.locator(".input-settings .cursor-list li").filter({ hasText: "Notebook" });
  await noWay.getByText("Sem caminho agora.").waitFor({ timeout: 20000 });
  await noWay.locator(".fine").getByText("Nenhuma entrada tem o nome Notebook.", { exact: false }).waitFor();
  // What is missing is one click away: the key leads to the Monitors page, where a screen is told whose it is.
  await noWay.getByRole("button", { name: "Dizer em qual tela ele está", exact: true }).click();
  await a.page.locator('.tab[aria-current="page"]').getByText("Monitores", { exact: true }).waitFor();
  await openSettings(a.page, "Teclado e mouse");
  await noWay.getByText("Sem caminho agora.").waitFor({ timeout: 20000 });
  await a.page.locator(".input-settings .notice.warn").getByText("Mouse Without Borders (PowerToys)").waitFor();
  assert.equal(await b.page.locator(".input-settings .notice.warn").count(), 0);
  await shot(a.page, "input-no-way-light");
  await modeOf(a).getByRole("button", { name: "Desligado", exact: true }).click();
  await modeOf(b).getByRole("button", { name: "Desligado", exact: true }).click();

  // A screen only the Notebook reaches: the Desktop asks for the switch, the Notebook makes it and confirms it.
  await a.page.locator(".tab").nth(0).click();
  const field = a.page.locator(".remote-row").filter({ hasText: "Field 15" });
  await field.waitFor({ timeout: 20000 });
  assert.equal(await field.locator(".remote-input").textContent(), "HDMI 1");
  await field.getByRole("button", { name: /DisplayPort 1$/ }).click();
  await field.locator(".switch-line").getByText("Troca confirmada pela leitura").waitFor({ timeout: 30000 });
  await field.locator(".remote-input").getByText("DisplayPort 1").waitFor({ timeout: 15000 });
  await b.page.locator(".tab").nth(0).click();
  await b.page.locator(".tile").filter({ hasText: "Field 15" }).locator(".tile-input").getByText("DP 1").waitFor({ timeout: 15000 });

  // The shared portrait screen, matched by its EDID key: the Desktop's panel says what the Notebook sees.
  await a.page.locator(".rail button").nth(0).click();
  await a.page.locator(".side .inspector .computer-row").filter({ hasText: "Notebook" }).getByText("vê HDMI 1").waitFor({ timeout: 15000 });
  // A computer name saved on the Notebook appears on the Desktop's screen for the same input.
  await b.page.evaluate(() => window.api.saveInputComputer("fixture:peer-portrait", "Studio 27", 18, 17, "Notebook"));
  await a.page.locator(".tile").nth(0).locator(".tile-pc").getByText("Notebook", { exact: true }).waitFor({ timeout: 15000 });
  await shot(a.page, "sync-monitors-light");
  // A name the Desktop gives the shared portrait screen shows on the Notebook too, which has not named it.
  await a.page.evaluate(() => window.api.saveMonitorAlias("fixture:portrait", "Studio 27", "Retrato"));
  await b.page.locator(".tile").filter({ hasText: "Retrato" }).first().waitFor({ timeout: 15000 });

  // Keep awake for all: the Desktop sets one hour on both, and each panel shows how the other stands.
  await a.page.locator(".awake-btn").click();
  const awakeA = a.page.getByRole("dialog", { name: "Manter acordado" });
  await awakeA.getByRole("group", { name: "Aplicar em" }).getByRole("button", { name: "Todos", exact: true }).click();
  await awakeA.getByRole("button", { name: "1 h", exact: true }).click();
  await b.page.locator(".awake-btn[data-active]").waitFor({ timeout: 15000 });
  assert.equal((await b.page.evaluate(() => window.api.getAwake())).settings.manual.mode, "until");
  await awakeA
    .locator(".awake-computers li")
    .filter({ hasText: "Notebook" })
    .getByText(/^Acordado até \d\d:\d\d$/)
    .waitFor({ timeout: 15000 });
  await shot(a.page, "sync-awake-light");
  // The Notebook turns only itself off; the Desktop stays awake and sees the change.
  await b.page.locator(".awake-btn").click();
  await b.page.getByRole("dialog", { name: "Manter acordado" }).getByRole("button", { name: "Desligado", exact: true }).click();
  await awakeA.locator(".awake-computers li").filter({ hasText: "Notebook" }).getByText("Repouso normal do Windows").waitFor({ timeout: 15000 });
  assert.equal((await a.page.evaluate(() => window.api.getAwake())).state.active, true);
  await awakeA.getByRole("group", { name: "Aplicar em" }).getByRole("button", { name: "Este computador", exact: true }).click();
  await awakeA.getByRole("button", { name: "Desligado", exact: true }).click();
  await a.page.keyboard.press("Escape");
  await b.page.keyboard.press("Escape");

  // A profile on the Desktop that keeps the Notebook awake: applied here, set there, reported per computer.
  const notebookId = (await a.page.evaluate(() => window.api.getSyncView())).peers.find((peer) => peer.name === "Notebook").id;
  await a.page.evaluate((id) => window.api.saveProfile({ id: "notebook", name: "Noturno", targets: [], awake: [{ computer: id, name: "Notebook", mode: "on" }] }), notebookId);
  await a.page.locator(".tab").nth(1).click();
  await a.page.locator(".profile").filter({ hasText: "Noturno" }).getByRole("button", { name: "Aplicar perfil: Noturno" }).click();
  await a.page.locator(".results .result-row").filter({ hasText: "Notebook" }).getByText("Aplicado", { exact: true }).waitFor({ timeout: 15000 });
  await b.page.locator(".awake-btn[data-active]").waitFor({ timeout: 15000 });
  assert.equal((await b.page.evaluate(() => window.api.getAwake())).settings.manual.mode, "on");
  assert.equal((await a.page.evaluate(() => window.api.getAwake())).state.active, false);
  await shot(a.page, "sync-profile-awake-light");
  await b.page.evaluate(() => window.api.setAwake({ mode: "off" }, false));
  await a.page.evaluate(() => window.api.removeProfile("notebook"));

  // Profiles copied from the Notebook. It has four: one on the shared portrait screen and on the screen only it
  // reaches, one on that screen alone, one with a shortcut and hours, and one the Desktop already has. The Desktop has
  // a profile of its own under the first one's name. Saving a profile changes no monitor.
  await b.page.evaluate(async () => {
    const studio = { path: "fixture:peer-portrait", name: "Studio 27" };
    const field = { path: "fixture:peer-field", name: "Field 15" };
    const work = [
      { ...studio, input: 15, levels: { brightness: 45 } },
      { ...field, input: 17 },
    ];
    await window.api.saveProfile({ id: "nb-work", name: "Trabalho", targets: work, awake: [{ computer: "this", mode: "on" }] });
    await window.api.saveProfile({ id: "nb-field", name: "Só o notebook", targets: [{ ...field, input: 15 }] });
    await window.api.saveProfile({ id: "nb-evening", name: "Fim do dia", targets: [{ ...studio, levels: { brightness: 20 } }], shortcut: "Ctrl+Alt+F", schedule: { days: [1, 2, 3, 4, 5], at: 1110 } });
    await window.api.saveProfile({ id: "nb-night", name: "Noite", targets: [{ ...studio, input: 17 }] });
  });
  await a.page.evaluate(async () => {
    await window.api.saveProfile({ id: "pc-work", name: "Trabalho", targets: [{ path: "fixture:portrait", name: "Studio 27", input: 16 }] });
    await window.api.saveProfile({ id: "pc-night", name: "Noite", targets: [{ path: "fixture:portrait", name: "Studio 27", input: 17 }] });
  });
  const manager = a.page.locator(".manager");
  const openImport = manager.getByRole("button", { name: "Importar", exact: true });
  await openImport.click();
  const importA = a.page.locator(".import");
  const importRow = (name) => importA.locator(".import-row").filter({ has: a.page.locator(".import-name", { hasText: name }) });
  await importRow("Trabalho").waitFor({ timeout: 15000 });
  assert.equal(await importA.locator(".import-row").count(), 4);
  await importA.locator(".import-peer-head").getByText("Notebook", { exact: true }).waitFor();
  // The list rests while the import is open, and nothing is marked or saved yet.
  assert.equal(await openImport.isDisabled(), true);
  assert.equal(await manager.getByRole("button", { name: "Aplicar perfil: Noite" }).isDisabled(), true);
  assert.equal(await importA.getByRole("button", { name: "Importar perfis", exact: true }).isDisabled(), true);
  // The shared screen comes under the Desktop's own path; the Notebook's own screen stays out. (The name given through
  // the API above reached the main process only: this page still calls the screen by its model.)
  const work = importRow("Trabalho");
  assert.deepEqual(await work.locator(".chip:not([data-out]):not(.awake-chip) > span").allTextContents(), ["Studio 27"]);
  assert.equal(await work.locator(".chip").first().locator("b").first().textContent(), "DP 1");
  assert.deepEqual(await work.locator(".chip[data-out]").allTextContents(), ["Field 15"]);
  await work.locator(".awake-chip").getByText("Notebook", { exact: true }).waitFor();
  await work.getByText("Trabalho (de Notebook)", { exact: true }).waitFor();
  await work.getByText("fica de fora: este computador não alcança essa tela.", { exact: false }).waitFor();
  await importRow("Só o notebook").getByText("Nenhuma tela ao alcance deste computador", { exact: true }).waitFor();
  await importRow("Noite").getByText("Já existe aqui, igual", { exact: true }).waitFor();
  assert.equal(await importRow("Noite").locator("input").count(), 0);
  const evening = importRow("Fim do dia");
  assert.equal(await evening.locator(".shortcut[data-left]").textContent(), "Ctrl+Alt+F");
  await evening.locator(".chip[data-left]").getByText("Dias úteis 18:30").waitFor();
  await evening.getByText("Vem sem o atalho e sem o horário, para não disparar nos dois computadores.", { exact: true }).waitFor();
  // Marked by the box, and by giving the copy a name: the pencil turns the name into a field.
  await work.locator("label.tick").click();
  assert.equal(await work.getByRole("checkbox", { name: "Trabalho" }).isChecked(), true);
  await evening.getByRole("button", { name: "Mudar o nome da cópia: Fim do dia" }).click();
  // While the name is a field the row is found by the field, not by the name.
  const nameField = importA.getByRole("textbox", { name: "Mudar o nome da cópia" });
  await nameField.fill("Tarde");
  await nameField.press("Enter");
  const renamed = importRow("Tarde");
  assert.equal(await renamed.getByRole("checkbox", { name: "Tarde" }).isChecked(), true);
  // A click anywhere on a row marks and unmarks it.
  await renamed.locator(".import-note").click();
  assert.equal(await renamed.getByRole("checkbox", { name: "Tarde" }).isChecked(), false);
  await renamed.locator(".import-note").click();
  await importA.getByRole("button", { name: "Importar 2 perfis", exact: true }).waitFor();
  await shot(a.page, "profile-import-light");
  await a.page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await shot(a.page, "profile-import-dark");
  await a.page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await importA.getByRole("button", { name: "Importar 2 perfis", exact: true }).click();
  const imported = a.page.locator(".bench .import-result");
  await imported.first().waitFor({ timeout: 15000 });
  assert.equal(await imported.count(), 2);
  await imported.filter({ hasText: "Trabalho (de Notebook)" }).getByText("Importado com outro nome: já havia um Trabalho aqui.", { exact: true }).waitFor();
  await imported.filter({ hasText: "Trabalho (de Notebook)" }).getByText("1 de 2 telas", { exact: true }).waitFor();
  await imported.filter({ hasText: "Trabalho (de Notebook)" }).getByText("Field 15 ficou de fora: este computador não alcança essa tela.", { exact: true }).waitFor();
  await imported.filter({ hasText: "Tarde" }).getByText("Importado.", { exact: true }).waitFor();
  const saved = (await a.page.evaluate(() => window.api.listProfiles())).profiles;
  const copy = saved.find((item) => item.name === "Trabalho (de Notebook)");
  assert.deepEqual(copy.targets, [{ path: "fixture:portrait", name: "Studio 27", input: 15, levels: { brightness: 45 } }]);
  assert.deepEqual(copy.awake, [{ computer: notebookId, name: "Notebook", mode: "on" }]);
  assert.notEqual(copy.id, "nb-work");
  const eveningCopy = saved.find((item) => item.name === "Tarde");
  assert.equal(
    saved.some((item) => item.name === "Fim do dia"),
    false,
  );
  assert.equal(eveningCopy.shortcut, undefined);
  assert.equal(eveningCopy.schedule, undefined);
  assert.equal(saved.length, 4);
  await manager.locator(".profile").filter({ hasText: "Trabalho (de Notebook)" }).waitFor();
  await shot(a.page, "profile-import-result-light");
  await a.page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await shot(a.page, "profile-import-result-dark");
  await a.page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  // Read again, the two copies are found by what they do: nothing is left to bring.
  await openImport.click();
  await importRow("Trabalho").getByText("Já existe aqui como Trabalho (de Notebook)", { exact: true }).waitFor({ timeout: 15000 });
  await importRow("Fim do dia").getByText("Já existe aqui como Tarde", { exact: true }).waitFor();
  assert.equal(await importA.getByRole("checkbox").count(), 0);
  await importA.getByRole("button", { name: "Cancelar", exact: true }).click();
  await imported.first().waitFor();
  // The Notebook's list is as it was.
  assert.equal((await b.page.evaluate(() => window.api.listProfiles())).profiles.length, 4);
  for (const side of [a, b]) await side.page.evaluate(async () => Promise.all((await window.api.listProfiles()).profiles.map((item) => window.api.removeProfile(item.id))));

  // DeskSwitch Input: the Notebook only takes keyboard and mouse; the Desktop sends and places it on its right. The
  // Desktop's stand-in pushes past its right edge, moves, clicks, types "a" and pushes back past the Notebook's left
  // edge. Neither side hooks or presses anything on this desktop.
  await openSettings(b.page, "Teclado e mouse");
  const inputB = b.page.locator(".input-settings");
  await inputB.getByRole("group", { name: "Neste computador" }).getByRole("button", { name: "Só receber", exact: true }).click();
  // The lock screen service on the Notebook: off until asked for, installed by the key, its state read back before
  // the key says so, and removed by the same key. Nothing is installed on this machine: a stand-in answers.
  await openMore(b.page, ".input-settings");
  const lockB = inputB.locator(".lock-row");
  const lockKeys = (row) => row.getByRole("group", { name: "Alcançar a tela de bloqueio" });
  await lockB.getByText("Serviço não instalado", { exact: true }).waitFor();
  assert.equal(await lockKeys(lockB).getByRole("button", { name: "Não", exact: true }).getAttribute("aria-pressed"), "true");
  await lockKeys(lockB).getByRole("button", { name: "Sim", exact: true }).click();
  await lockB.getByText("Serviço instalado e ativo", { exact: true }).waitFor({ timeout: 10000 });
  assert.equal((await b.page.evaluate(() => window.api.getLockService())).state, "running");
  await lockB.scrollIntoViewIfNeeded();
  // The Notebook runs in the dark theme: both are captured and it goes back to its own.
  await b.page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await shot(b.page, "input-lock-service-light");
  await b.page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await shot(b.page, "input-lock-service-dark");
  await lockKeys(lockB).getByRole("button", { name: "Não", exact: true }).click();
  await lockB.getByText("Serviço não instalado", { exact: true }).waitFor({ timeout: 10000 });
  await openSettings(a.page, "Teclado e mouse");
  const inputA = a.page.locator(".input-settings");
  await inputA.getByRole("group", { name: "Neste computador" }).getByRole("button", { name: "Enviar e receber", exact: true }).click();
  // On the Desktop the administrator says no: nothing changes, and the page says why.
  await inputA.locator(".more-row").getByText("Tela de bloqueio: não alcança", { exact: true }).waitFor();
  await openMore(a.page, ".input-settings");
  const lockA = inputA.locator(".lock-row");
  await lockKeys(lockA).getByRole("button", { name: "Sim", exact: true }).click();
  await lockA.getByText("O pedido de administrador foi recusado. Nada mudou.", { exact: true }).waitFor({ timeout: 10000 });
  await lockA.getByText("Serviço não instalado", { exact: true }).waitFor();
  const where = inputA.getByRole("combobox", { name: "Onde fica: Notebook" });
  await where.waitFor({ timeout: 15000 });
  await until(a.page, () => window.api.getSyncView().then((view) => view.peers.some((peer) => peer.state?.input?.accepts)), 15000);
  // By now the portrait screen's input carries the Notebook's name: the page says the cursor goes through it.
  await inputA.locator(".cursor-list").getByText("O cursor passa pela tela", { exact: false }).waitFor({ timeout: 15000 });
  await where.selectOption("right");
  await until(b.page, () => window.api.getInput().then((view) => view.last?.role === "received" && view.state.role === "idle"), 20000);
  const received = await b.page.evaluate(() => window.api.getInput());
  assert.equal(received.last.name, "Desktop");
  assert.equal(received.last.events, 7);
  await until(a.page, () => window.api.getInput().then((view) => view.last?.role === "sent" && view.state.role === "idle"), 15000);
  await inputA.getByText("Última vez enviado para Notebook:").waitFor();
  await inputB.getByText("Última vez recebido de Desktop:").waitFor();
  await inputA.scrollIntoViewIfNeeded();
  await shot(a.page, "input-settings-light");
  // A second trip, and this time the click "locks" the Notebook: it gives keyboard and mouse back with the reason,
  // the Desktop ends its session by itself and both pages say why.
  await where.selectOption("none");
  await where.selectOption("right");
  await until(a.page, () => window.api.getInput().then((view) => view.last?.role === "sent" && view.last.secure === true && view.state.role === "idle"), 20000);
  const shut = await b.page.evaluate(() => window.api.getInput());
  assert.equal(shut.state.role, "idle");
  assert.equal(shut.last.secure, true);
  // Two moves and the press that locked it arrived; the release found the password prompt.
  assert.equal(shut.last.events, 4);
  await inputA.getByText("Voltou sozinho porque Notebook entrou numa tela protegida do Windows", { exact: false }).waitFor();
  await inputB.getByText("Devolvido porque este computador entrou numa tela protegida do Windows", { exact: false }).waitFor();
  await inputA.locator("p.fine", { hasText: "Última vez enviado para" }).scrollIntoViewIfNeeded();
  await shot(a.page, "input-secure-light");
  await a.page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await shot(a.page, "input-secure-dark");
  await a.page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  // Both trips are in each computer's history, newest first, with how they ended and the same session id on both sides:
  // what explains a session that went wrong afterwards. Counts only, never which key.
  const diaryA = (await a.page.evaluate(() => window.api.getInput())).diary;
  const diaryB = (await b.page.evaluate(() => window.api.getInput())).diary;
  assert.deepEqual(
    diaryA.slice(0, 2).map((item) => [item.role, item.name, item.end]),
    [
      ["sent", "Notebook", "secure"],
      ["sent", "Notebook", "returned"],
    ],
  );
  assert.deepEqual(
    diaryB.slice(0, 2).map((item) => [item.role, item.name, item.end]),
    [
      ["received", "Desktop", "secure"],
      ["received", "Desktop", "edge"],
    ],
  );
  // The first trip: its events were moves, one click (press and release) and one key (press and release).
  assert.deepEqual([diaryB[1].moves, diaryB[1].clicks, diaryB[1].keys, diaryB[1].unfollowed, diaryB[1].refused], [received.last.events - 4, 1, 1, 0, 0]);
  assert.deepEqual(diaryB[1].front, { program: "notepad.exe", admin: false });
  // The first trip found the Desktop's waiting cursor moved by another program: counted there, with the program in front.
  assert.deepEqual([diaryA[1].displaced, diaryA[1].mover], [3, { program: "notepad.exe", admin: false }]);
  assert.equal(diaryA.length, 14);
  assert.deepEqual(
    diaryA.slice(0, 2).map((item) => item.sid),
    diaryB.slice(0, 2).map((item) => item.sid),
  );
  // Each computer hands the other its own account, only of the sessions between them.
  const fromB = await a.page.evaluate(() => window.api.inputDiaries());
  assert.deepEqual(
    fromB.map((item) => [item.name, item.status]),
    [["Notebook", "ok"]],
  );
  assert.deepEqual(
    fromB[0].diary.map((item) => item.sid),
    diaryA.slice(0, 2).map((item) => item.sid),
  );
  // The history opens over the window from a key: each session once, with both computers' accounts, ten at a time.
  for (const [page, section, name, sides] of [
    [a.page, inputA, "input-history-desktop", ["Desktop", "Notebook"]],
    [b.page, inputB, "input-history-notebook", ["Notebook", "Desktop"]],
  ]) {
    await section.locator(".input-history-row").getByRole("button", { name: "Ver histórico", exact: true }).click();
    const plate = page.locator("dialog.about-window");
    const latest = plate.locator(".history-list li").first();
    await latest.locator("dt").nth(1).waitFor({ timeout: 10000 });
    assert.deepEqual(await latest.locator("dt").allTextContents(), sides);
    await plate.getByText("tela protegida do Windows", { exact: false }).first().waitFor();
    await plate.getByText("movimentos com o cursor tirado do lugar por outro programa: 3", { exact: false }).first().waitFor();
    if (page === a.page) {
      // Fourteen sessions here: ten, then the rest on request.
      assert.equal(await plate.locator(".history-list li").count(), 10);
      await plate.getByRole("button", { name: "Mostrar mais (10 de 14)", exact: true }).waitFor();
    }
    for (const theme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.waitForTimeout(250);
      await page.screenshot({ path: `validation/${name}-${theme}.png` });
    }
    if (page === a.page) {
      await plate.locator(".history-foot").scrollIntoViewIfNeeded();
      await page.screenshot({ path: `validation/${name}-paged-dark.png` });
      await plate.getByRole("button", { name: "Mostrar mais (10 de 14)", exact: true }).click();
      await plate.locator(".history-list li").nth(13).waitFor();
      assert.equal(await plate.getByRole("button", { name: /^Mostrar mais/ }).count(), 0);
      await plate.locator(".history-foot").scrollIntoViewIfNeeded();
      await page.screenshot({ path: `validation/${name}-more-dark.png` });
    }
    await page.keyboard.press("Escape");
    await plate.waitFor({ state: "detached" });
  }
  // Sobre's diagnostic, read without the clipboard: the paired computer with its version, and Keyboard and mouse.
  const diagnostic = await a.page.evaluate(() => window.api.getDiagnostic());
  assert.ok(diagnostic.includes("Sync: on · paired: 1"), diagnostic.join("\n"));
  assert.ok(
    diagnostic.some((line) => /^ {2}Notebook · online · \d+\.\d+\.\d+ · keyboard and mouse yes/.test(line)),
    diagnostic.join("\n"),
  );
  assert.ok(
    diagnostic.some((line) => line.startsWith("Keyboard and mouse: both · follow on · idle")),
    diagnostic.join("\n"),
  );
  await a.page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await b.page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });

  // The search of Settings, with More options closed: the lock screen option is found by a word of its name, and
  // choosing it opens the row and marks the option. Chosen with Enter, an option takes the focus.
  const moreA = inputA.locator(".more-row");
  await moreA.click();
  assert.equal(await moreA.getAttribute("aria-expanded"), "false");
  const navA = a.page.locator(".settings-nav");
  const searchA = navA.getByRole("searchbox", { name: "Procurar nas configurações" });
  await searchA.fill("bloqueio");
  const foundA = navA.locator(".find-item");
  await foundA.getByText("Teclado e mouse · Mais opções", { exact: true }).waitFor();
  assert.equal(await foundA.count(), 1);
  assert.equal(await foundA.locator(".find-missing").count(), 0);
  await foundA.first().click();
  await inputA.locator(".lock-row[data-found]").waitFor();
  assert.equal(await moreA.getAttribute("aria-expanded"), "true");
  await shot(a.page, "find-lock-light");
  await searchA.fill("onde fica");
  await searchA.press("Enter");
  await inputA.locator(".input-peers[data-found]").waitFor();
  assert.equal(await a.page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Onde fica: Notebook");
  await navA.getByRole("button", { name: "Limpar busca", exact: true }).click();
  await navA.locator(".settings-item[aria-current=page]").getByText("Teclado e mouse", { exact: true }).waitFor();

  // Back to the default in More options: what is not as it comes is named, one key puts it back, and the same line
  // undoes it. The Notebook goes to the left first: the stand-in only plays a trip to the right.
  const footA = inputA.locator(".more-foot");
  const settingsA = async () => (await a.page.evaluate(() => window.api.getInput())).settings;
  await footA.getByText("Fora do padrão: Onde fica", { exact: true }).waitFor();
  await where.selectOption("left");
  await inputA.getByRole("group", { name: "Seguir as telas" }).getByRole("button", { name: "Não", exact: true }).click();
  await footA.getByText("Fora do padrão: Seguir as telas, Onde fica", { exact: true }).waitFor();
  await footA.scrollIntoViewIfNeeded();
  await shot(a.page, "input-reset-light");
  await footA.getByRole("button", { name: "Voltar ao padrão", exact: true }).click();
  await footA.getByText("Voltou ao padrão.", { exact: true }).waitFor();
  let putBack = await settingsA();
  assert.deepEqual([putBack.mode, putBack.follow, putBack.neighbors], ["both", true, {}]);
  assert.equal(await where.inputValue(), "none");
  await footA.getByRole("button", { name: "Desfazer", exact: true }).click();
  await footA.getByText("Fora do padrão: Seguir as telas, Onde fica", { exact: true }).waitFor();
  putBack = await settingsA();
  assert.deepEqual([putBack.follow, Object.values(putBack.neighbors)], [false, ["left"]]);
  await footA.getByRole("button", { name: "Voltar ao padrão", exact: true }).click();
  await footA.getByText("Voltou ao padrão.", { exact: true }).waitFor();
  await inputA.getByRole("group", { name: "Neste computador" }).getByRole("button", { name: "Desligado", exact: true }).click();
  await inputB.getByRole("group", { name: "Neste computador" }).getByRole("button", { name: "Desligado", exact: true }).click();

  // DeskSwitch Clipboard: the Notebook only takes copies; the Desktop's stand-in "copies" a line every 1.5 s. The copy
  // goes over the session, the Notebook's stand-in takes it, and the Desktop hears it was placed. Neither side reads or
  // writes this desktop's clipboard.
  await openSettings(b.page, "Área de transferência");
  await openSettings(a.page, "Área de transferência");
  const clipB = b.page.locator(".clip-settings");
  await clipB.scrollIntoViewIfNeeded();
  await clipB.getByRole("group", { name: "Neste computador" }).getByRole("button", { name: "Só receber", exact: true }).click();
  const clipA = a.page.locator(".clip-settings");
  await clipA.scrollIntoViewIfNeeded();
  await clipA.getByRole("group", { name: "Neste computador" }).getByRole("button", { name: "Enviar e receber", exact: true }).click();
  await clipA.getByText("Compartilhada com Notebook").waitFor({ timeout: 15000 });
  await until(b.page, () => window.api.getClipboard().then((view) => view.last?.role === "received" && view.last.confirmed), 20000);
  const copied = await b.page.evaluate(() => window.api.getClipboard());
  assert.equal(copied.last.name, "Desktop");
  assert.deepEqual(copied.last.kinds, ["text"]);
  await until(a.page, () => window.api.getClipboard().then((view) => view.last?.role === "sent" && view.last.confirmed), 15000);
  await clipA.getByText("Cópia colocada na área de transferência de Notebook", { exact: false }).waitFor();
  await clipB.getByText("Cópia recebida de Desktop", { exact: false }).waitFor();
  await clipA.scrollIntoViewIfNeeded();
  await shot(a.page, "clipboard-settings-light");
  await a.page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await shot(a.page, "clipboard-settings-dark");
  await a.page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await clipA.getByRole("group", { name: "Neste computador" }).getByRole("button", { name: "Desligada", exact: true }).click();
  await clipB.getByRole("group", { name: "Neste computador" }).getByRole("button", { name: "Desligada", exact: true }).click();

  // A new name for the Notebook reaches the Desktop: the sessions start again and greet with it.
  assert.equal(await b.page.evaluate(() => window.api.renameComputer("Portátil").then((view) => view.me.name)), "Portátil");
  await until(a.page, () => window.api.getSyncView().then((view) => view.peers.some((peer) => peer.name === "Portátil" && peer.online)), 20000);

  // Unpairing on one side removes the pairing on both.
  await openSettings(a.page, "Sincronização");
  await syncA.locator(".sync-row").filter({ hasText: "Portátil" }).getByRole("button", { name: "Desfazer pareamento" }).click();
  await openSettings(b.page, "Sincronização");
  await syncB.getByText("Nenhum computador pareado.").waitFor({ timeout: 15000 });
  await syncA.getByText("Nenhum computador pareado.").waitFor();
  for (const side of [a, b]) {
    await side.page.evaluate(() => setTimeout(() => window.close(), 0));
    assert.equal((await side.exit)[0], 0);
  }
  console.log(
    "sync: pairing, remote switch, shared screen, shared names, keep awake for all, a profile keeping the other awake, profiles copied across, keyboard and mouse across, clipboard across, renaming and unpairing OK",
  );
} finally {
  for (const side of launched) {
    if (side.child.exitCode === null && side.child.signalCode === null && side.child.pid) {
      execFileSync("taskkill", ["/PID", String(side.child.pid), "/T", "/F"], { windowsHide: true });
      await side.exit;
    }
    await rm(side.profile, { recursive: true, force: true, maxRetries: 5 });
  }
}
