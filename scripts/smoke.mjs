import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import electron from "electron";
import { testCodeWithoutPorts, testComputerDisplay, testPortCache, testUnmappedInputs, testProvenSamsung } from "./smoke-inputs.mjs";
import { testQuickPanel } from "./smoke-quick.mjs";
import { testComeback } from "./smoke-comeback.mjs";
import { testAwake } from "./smoke-awake.mjs";
import { testCoffee } from "./smoke-coffee.mjs";
import { testShortcuts } from "./smoke-shortcuts.mjs";
import { testAbout } from "./smoke-about.mjs";
import { testOwnInputs } from "./smoke-own.mjs";
import { testUsbFollow } from "./smoke-usb.mjs";
import { testBuiltIn } from "./smoke-builtin.mjs";
import { testFirstUse } from "./smoke-first.mjs";
import { openSettings } from "./smoke-settings.mjs";
import { testBackToDefault, testNarrowSearch, testSettingsSearch } from "./smoke-find.mjs";

const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const profile = await mkdtemp(join(tmpdir(), "deskswitch-smoke-"));
const dev = process.argv.includes("--dev");
const live = process.argv.includes("--live");
// --packaged opens release/win-unpacked (npm run dist:dir) to prove the package loads without the development tree.
const packaged = process.argv.includes("--packaged");
const packagedExe = join(process.cwd(), "release", "win-unpacked", "DeskSwitch.exe");
// The package carries the lock screen service as a resource: the installed app installs it from there.
if (packaged) assert.ok((await readFile(join(process.cwd(), "release", "win-unpacked", "resources", "service", "DeskSwitchLockService.exe"))).length > 4096, "no lock screen service in the package");
// --only=<scenario>[,<scenario>] runs those fixture scenarios in the themes they are listed with, in suite order.
const only = process.argv.find((arg) => arg.startsWith("--only="))?.slice(7);
const env = { ...process.env, DESKSWITCH_TEST_USER_DATA: profile, DESKSWITCH_FIXTURE: live ? "0" : "1" };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_RENDERER_URL;
const flags = [`--user-data-dir=${profile}`, "--remote-debugging-port=0"];
const api = [
  "listMonitorAliases",
  "saveMonitorAlias",
  "listInputComputers",
  "saveInputComputer",
  "listProfiles",
  "saveProfile",
  "removeProfile",
  "onProfileActivate",
  "runProfile",
  "reportProfile",
  "onProfileOutcome",
  "onProfiles",
  "profileAwake",
  "profileOffers",
  "importProfiles",
  "setAppearance",
  "getVersion",
  "getAbout",
  "getDiagnostic",
  "openAboutLink",
  "listDisplays",
  "readInput",
  "switchInput",
  "onTopologyChanged",
  "saveMonitorInputs",
  "onDisplayTargets",
  "getUpdateStatus",
  "checkForUpdates",
  "installUpdate",
  "onUpdateStatus",
  "getSyncView",
  "onSyncView",
  "setSyncEnabled",
  "startPairing",
  "answerPairing",
  "unpairComputer",
  "renameComputer",
  "remoteSwitch",
  "onRemoteSwitch",
  "readPicture",
  "setPicture",
  "getKnownDisplays",
  "onKnownDisplays",
  "resizeQuick",
  "hideQuick",
  "openMainWindow",
  "onQuickShown",
  "quickSwitch",
  "getPreferences",
  "setPreference",
  "setShortcut",
  "pauseShortcuts",
  "onPreferences",
  "firstUseSeen",
  "getAwake",
  "setAwake",
  "updateAwake",
  "onAwake",
  "runningPrograms",
  "onInputReading",
  "getComeback",
  "onComeback",
  "restoreComeback",
  "bringScreensHome",
  "dismissComeback",
  "getInput",
  "setInput",
  "onInput",
  "inputDiaries",
  "getLockService",
  "installLockService",
  "removeLockService",
  "onLockService",
  "getUsb",
  "setUsb",
  "listUsbDevices",
  "onUsb",
  "getClipboard",
  "setClipboard",
  "onClipboard",
];

async function openAndClose(theme, scenario = "monitors") {
  if (only && !only.split(",").includes(scenario)) return;
  const launchEnv = {
    ...env,
    DESKSWITCH_FIXTURE_TOPOLOGY: scenario === "quick" || scenario === "first-use" ? "monitors" : scenario,
    DESKSWITCH_FIXTURE_KEEP_INPUT: scenario === "unchanged" ? "1" : "0",
    ...(scenario === "quick" ? { DESKSWITCH_TEST_QUICK: "1", DESKSWITCH_TEST_TRAY: "1" } : {}),
    ...(scenario === "monitors" ? { DESKSWITCH_TEST_UPDATE: "play" } : {}),
    ...(scenario === "usb" ? { DESKSWITCH_TEST_USB: "play" } : {}),
    ...(scenario === "first-use" ? { DESKSWITCH_TEST_FIRST_USE: "1" } : {}),
  };
  // The suite shares one data folder, and earlier scenarios saved preferences there. The first run of the first-use
  // scenario plays a computer that never opened the app: it starts without them.
  if (scenario === "first-use" && theme === "light") await rm(join(profile, "preferences.json"), { force: true });
  const child = dev
    ? spawn(process.execPath, ["node_modules/electron-vite/bin/electron-vite.js", "dev", "--", ...flags], { env: launchEnv, windowsHide: true })
    : packaged
      ? spawn(packagedExe, flags, { env: launchEnv, windowsHide: true, cwd: tmpdir() })
      : spawn(electron, [".", ...flags], { env: launchEnv, windowsHide: true });
  const exit = once(child, "exit");
  let timer;
  // A failing scenario leaves a capture of the main window behind, for diagnosis.
  let failPage = null;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Electron did not finish in time")), live ? 300000 : 60000);
  });
  try {
    const endpoint = new Promise((resolve, reject) => {
      let output = "";
      const read = (chunk) => {
        output = (output + chunk).slice(-16000);
        const match = output.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[\da-f-]+)\s/);
        if (match) resolve(match[1]);
      };
      child.stdout.on("data", read);
      child.stderr.on("data", read);
      child.once("exit", (code) => reject(new Error(`Electron exited (${code}): ${output}`)));
    });
    const browser = await chromium.connectOverCDP(await Promise.race([endpoint, deadline]));
    const context = browser.contexts()[0];
    // The quick panel is a second page; the main window is the one that is not it.
    let page = context.pages().find((candidate) => !candidate.url().includes("view=quick"));
    page ??= await context.waitForEvent("page", { timeout: 10000, predicate: (candidate) => !candidate.url().includes("view=quick") });
    failPage = page;
    await page.emulateMedia({ colorScheme: theme, reducedMotion: theme === "dark" ? "reduce" : "no-preference" });
    const shot = async (name, locator = page) => {
      if (dev || live) return;
      // Let color transitions settle so captures show resting states.
      await page.waitForTimeout(250);
      await locator.screenshot({ path: `validation/${name}-${theme}.png` });
    };
    const tab = (index) => page.locator(".tab").nth(index).click();
    const rail = (index) => page.locator(".rail button").nth(index).click();
    const idle = () => page.waitForFunction(() => document.querySelector(".bar-tools .icon-btn")?.disabled === false);
    const inspector = page.locator(".side .inspector");
    const readout = inspector.locator(".readout-value");

    // A cold first launch can finish the startup scan before the debugger attaches; the screen is checked when seen.
    await page.locator(".boot, .bar").first().waitFor({ timeout: 20000 });
    if (!live && scenario === "monitors" && (await page.locator(".boot").count())) {
      await page.locator(".boot-status small").waitFor();
      // The version is part of the startup stamp; the scan may end first on a fast machine.
      await page.waitForFunction((expected) => !document.querySelector(".boot") || document.querySelector(".boot-version")?.textContent?.endsWith(expected), version);
      assert.equal(await page.locator(".bar, .status, .stage, .inspector").count(), 0);
      assert.equal(await page.locator(".boot-track span").evaluate((el) => getComputedStyle(el).animationName === "none"), theme === "dark");
      await shot("startup");
    }
    await page
      .locator(".status")
      .getByText(new RegExp(`^(Versão|Version) ${version.replaceAll(".", "\\.")}$`))
      .waitFor({ timeout: live ? 280000 : 12000 });
    assert.equal(await page.locator(".boot").count(), 0);
    assert.equal(new URL(page.url()).protocol, dev ? "http:" : "file:");
    const state = await page.evaluate(() => ({ api: Object.keys(window.api), node: typeof window.require, theme: getComputedStyle(document.documentElement).colorScheme }));
    assert.deepEqual(state, { api, node: "undefined", theme });
    if (!live && scenario !== "first-use") {
      // Fix the language so labels and captures do not depend on the machine locale.
      await tab(3);
      await page.getByRole("button", { name: "Português do Brasil" }).click();
      await page.locator(".tab[aria-current=page]").getByText("Configurações", { exact: true }).waitFor();
      await tab(0);
    }

    if (live) {
      const targets = await page.evaluate(() => window.api.listDisplays());
      console.log(`QueryDisplayConfig: ${targets.length} active targets`);
      for (const target of targets) {
        if (!target.pathKnown) continue;
        const reading = await page.evaluate((id) => window.api.readInput(id), target.id);
        const at = target.bounds ? `${target.bounds.width}x${target.bounds.height} at ${target.bounds.x},${target.bounds.y}` : "no bounds";
        console.log(
          `${target.name || "Unnamed"}: ${reading.issue || "confirmed"}; VCP 0x60=${reading.input}; advertised=${reading.advertised}; connector=${target.connector}; key=${target.physical ?? "none"}; ${at}`,
        );
      }
    } else if (scenario === "input-conflict" || scenario === "input-unverified") {
      await testUnmappedInputs(page, scenario, (name) => shot(name));
      if (scenario === "input-conflict") await testOwnInputs(page, (name) => shot(name));
    } else if (scenario === "verified-dp") {
      await testProvenSamsung(page, (name) => shot(name));
      await testComputerDisplay(page, (name) => shot(name));
      if (theme === "dark") {
        // Removed by the owner, the proven inputs stay removed: the next listing does not give them again.
        assert.equal((await page.evaluate(() => window.api.saveMonitorInputs("fixture:portrait", "LS27A600U", null))).find((target) => target.id === "fixture:portrait").own, undefined);
        assert.equal((await page.evaluate(() => window.api.listDisplays())).find((target) => target.id === "fixture:portrait").own, undefined);
      }
    } else if (scenario === "port-cache") {
      await testPortCache(page);
      await idle();
      await shot("port-cache");
    } else if (scenario === "comeback") {
      await testComeback(page, (name, locator) => shot(name, locator));
    } else if (scenario === "quick") {
      await testQuickPanel({
        page,
        context,
        theme,
        shot,
        exit,
        // A second launch with the same data folder hands over to the running app, which shows its window again.
        secondInstance: async () => {
          const second = spawn(electron, [".", ...flags], { env: launchEnv, windowsHide: true });
          assert.equal((await once(second, "exit"))[0], 0);
        },
      });
    } else if (scenario === "usb") {
      await testUsbFollow(page, (name) => shot(name));
    } else if (scenario === "first-use") {
      // The two themes share one data folder: only the first run finds a computer that never opened the app.
      await testFirstUse(page, (name) => shot(name), theme === "light");
    } else if (scenario === "input-code-only") {
      await testCodeWithoutPorts(page);
    } else if (scenario === "partial-after-switch") {
      const tile = page.locator(".tile").nth(1);
      await tile.getByRole("button", { name: /DisplayPort 1$/ }).click();
      await inspector
        .getByText(/^(Aguardando confirmação do monitor|Awaiting monitor confirmation)$/)
        .first()
        .waitFor();
      assert.equal(await readout.textContent(), "DisplayPort 1");
      for (const panel of [tile, inspector]) {
        assert.equal(await panel.locator("button.key").count(), 3);
        assert.equal(await panel.locator("button[data-pending][aria-pressed=true]:disabled").count(), 1);
      }
      await shot("switching");
      await inspector
        .locator(".switch-line")
        .getByText(/Troca confirmada pela leitura|Switch confirmed by readback/)
        .waitFor();
      await inspector.getByText(/Última lista conhecida|Last known input list/).waitFor();
      await idle();
      await page.locator(".bar-tools .icon-btn").first().click();
      await idle();
      assert.equal(await tile.locator("button.key").count(), 3);
      const back = inspector.getByRole("button", { name: /HDMI 1$/ });
      assert.equal(await back.isEnabled(), true);
      await back.click();
      await inspector
        .locator(".switch-line")
        .getByText(/Não foi possível ler a lista de entradas|Could not read the input list/)
        .waitFor();
      assert.equal(await page.evaluate(async () => (await window.api.readInput("fixture:primary")).input), 15);
    } else if (scenario === "removed-after-switch") {
      await inspector.getByRole("button", { name: /DisplayPort 1$/ }).click();
      await inspector
        .locator(".readout")
        .getByText(/^(Indisponível|Unavailable)$/)
        .waitFor();
      // The removed target moves to the end of the list but stays selected.
      assert.match(await page.locator(".rail button[aria-pressed=true][data-offline]").getAttribute("title"), /Mesa principal/);
      assert.equal(await inspector.locator("button.key:disabled").count(), 3);
      assert.equal(await inspector.locator("button[data-last-known][aria-pressed=false]").textContent(), "HDMI 1");
      assert.equal(await page.locator(".tile").count(), 3);
      assert.equal(await page.evaluate(() => window.api.switchInput("fixture:primary", "Panel 24", 17)), "missingTarget");
      await shot("removed");
    } else if (scenario === "ports-unavailable") {
      await inspector.getByText(/Não foi possível ler a lista de entradas|Could not read the input list/).waitFor();
      // Without any list, a code is not tied to a port name: the panel shows the raw code and keeps switching off.
      assert.equal(await readout.textContent(), "Fonte não identificada");
      await inspector.getByText(/VCP 0x0F$/).waitFor();
      assert.equal(await inspector.locator("button.key").count(), 0);
      assert.equal(await page.locator(".tile").nth(1).locator("button.key").count(), 0);
      assert.equal(await page.evaluate(() => window.api.switchInput("fixture:primary", "Panel 24", 17)), "inputUnverified");
    } else if (scenario === "unchanged") {
      await page
        .locator(".tile")
        .nth(1)
        .getByRole("button", { name: /DisplayPort 1$/ })
        .click();
      await inspector
        .locator(".switch-line")
        .getByText(/O monitor continua informando outra entrada|The monitor still reports a different input/)
        .waitFor();
      await idle();
      assert.equal(await readout.innerText(), "HDMI 1");
      await shot("unchanged");
    } else if (scenario === "built-in") {
      await testBuiltIn(page, (name, locator) => shot(name, locator));
    } else if (scenario !== "monitors") {
      await page
        .getByText(scenario === "empty" ? /O Windows não informou destinos ativos|Windows reported no active targets/ : /Não foi possível atualizar a topologia|Could not refresh the topology/)
        .waitFor();
      assert.equal(await page.locator(".bar-tools .icon-btn").first().isEnabled(), true);
      await shot(scenario);
    } else {
      const tiles = page.locator(".tile");
      await tiles.nth(3).waitFor();
      assert.equal(await tiles.count(), 4);
      assert.equal(await page.locator(".rail button:not(.rail-all)").count(), 4);
      assert.equal(await page.locator(".rail button[aria-pressed=true]").textContent(), "02");
      await idle();
      assert.equal(await readout.textContent(), "HDMI 1");
      await inspector.locator(".readout").getByText("Confirmada", { exact: true }).waitFor();
      await page.locator(".bar-tools .icon-btn").first().click();
      await page
        .locator(".status")
        .getByText(/^Lendo /)
        .waitFor();
      assert.equal(await page.locator(".boot").count(), 0);
      assert.equal(await tiles.count(), 4);
      await idle();

      const screen = tiles.nth(1);
      const rename = async (value) => {
        await inspector.getByRole("button", { name: "Renomear monitor" }).click();
        await inspector.locator(".rename input").fill(value);
        await inspector.getByRole("button", { name: "Salvar nome" }).click();
        await inspector.locator(".rename").waitFor({ state: "hidden" });
      };
      const renamedKey = screen.getByRole("button", { name: /Mesa principal.*HDMI 1$/ });
      if (theme === "light") {
        await assert.rejects(page.evaluate(() => window.api.saveMonitorAlias("other", "Panel 24", "Ignored")));
        await assert.rejects(page.evaluate(() => window.api.saveMonitorAlias("fixture:primary", "Wrong", "Ignored")));
        await rename("Mesa principal");
      } else {
        await renamedKey.waitFor();
        await rename("");
        await screen.getByRole("button", { name: /Panel 24.*HDMI 1$/ }).waitFor();
        await rename("Mesa principal");
      }
      await renamedKey.waitFor();
      await screen.locator(".tile-name").getByText("Mesa principal", { exact: true }).waitFor();
      assert.equal(
        await tiles
          .nth(2)
          .getByText(/Mesa principal/)
          .count(),
        0,
      );
      await inspector.locator(".insp-mode").getByText("Panel 24", { exact: true }).waitFor();

      assert.equal(await page.evaluate(async () => (await window.api.readInput("fixture:primary")).input), 17);
      assert.equal(await screen.getByRole("button", { name: /HDMI 1$/ }).isDisabled(), true);
      assert.equal(await tiles.nth(2).locator("button.key").count(), 0);
      assert.equal(await page.evaluate(() => window.api.switchInput("fixture:primary", "Panel 24", 22)), "unsupportedInput");
      assert.equal(await page.evaluate(() => window.api.switchInput("other", "Panel 24", 15)), "missingTarget");
      assert.equal(await page.evaluate(() => window.api.switchInput("fixture:primary", "Wrong", 15)), "missingTarget");
      await rail(0);
      await screen.getByRole("button", { name: /HDMI 2$/ }).click();
      assert.equal(await page.locator(".rail button[aria-pressed=true]").textContent(), "02");
      await readout.getByText("HDMI 2", { exact: true }).waitFor();
      await idle();
      await inspector.getByRole("button", { name: /HDMI 1$/ }).click();
      await readout.getByText("HDMI 1", { exact: true }).waitFor();
      await idle();
      const portrait = await tiles.first().boundingBox();
      assert.ok(portrait.width < portrait.height);
      await tiles.first().locator(".tile-hit").focus();
      await page.keyboard.press("Enter");
      assert.equal(await page.locator(".rail button[aria-pressed=true]").textContent(), "01");
      await inspector.locator(".readout").getByText("Confirmada", { exact: true }).waitFor();
      await rail(2);
      await inspector.getByText(/VCP 0x60\.$/).waitFor();
      await shot("failed");

      await tab(1);
      const bench = page.locator(".bench");
      if (theme === "light") {
        await page.getByRole("button", { name: "Criar perfil", exact: true }).click();
        await bench.locator(".editor-name input").fill("Studio QA");
        // Each monitor shows its own ports; the ones it never declared wait behind "Outras entradas".
        const firstRow = bench.locator(".assign").nth(0);
        assert.equal(await firstRow.locator(".key[data-manual]").count(), 0);
        await firstRow.getByRole("button", { name: "Outras entradas", exact: true }).click();
        assert.ok((await firstRow.locator(".key[data-manual]").count()) > 0);
        await firstRow.getByRole("button", { name: "Só as do monitor", exact: true }).click();
        assert.equal(await firstRow.locator(".key[data-manual]").count(), 0);
        await bench.locator(".assign").nth(0).getByText("HDMI 1", { exact: true }).click();
        await bench.locator(".assign").nth(2).getByText("HDMI 1", { exact: true }).click();
        await bench.locator(".assign").nth(1).getByText("DP 1", { exact: true }).click();
        // A picture level rides along with the input: set before the switch, reported on its own line.
        await bench.locator(".assign").nth(0).getByRole("spinbutton", { name: "Brilho", exact: true }).fill("30");
        await shot("profile-edit");
        await bench.getByRole("button", { name: "Salvar perfil", exact: true }).click();
      } else {
        await page.locator(".profile").getByRole("button", { name: "Editar", exact: true }).click();
        await bench.locator(".assign").nth(3).waitFor();
        await shot("profile-edit");
        await bench.getByRole("button", { name: "Cancelar", exact: true }).click();
      }
      await page.locator(".profile-name").getByText("Studio QA", { exact: true }).waitFor();
      await page.locator(".chip").getByText("Mesa principal", { exact: true }).waitFor();
      assert.equal(await page.evaluate(async () => (await window.api.readInput("fixture:primary")).input), 17);

      await tab(0);
      await rail(1);
      await page.locator(".preset").click();
      const results = page.locator(".results");
      await results.getByText(/^(Já estava nessa entrada|Already on this input)$/).waitFor();
      await results.getByText(/^(Troca confirmada pela leitura|Switch confirmed by readback)$/).waitFor();
      await results.getByText(/^(Nenhuma entrada anunciada|No inputs advertised)$/).waitFor();
      await idle();
      assert.equal(await results.locator(".result-row").count(), 3);
      await results
        .locator(".result-level")
        .getByText(/^(Confirmado pelo monitor\.|Confirmed by the monitor\.)$/)
        .waitFor();
      assert.equal((await page.evaluate(() => window.api.readPicture("fixture:portrait", "Studio 27"))).brightness.current, 30);
      assert.equal(await readout.textContent(), "DisplayPort 1");
      assert.ok(
        await page.locator(".tile-keys button").evaluateAll((all) => {
          // Keys hidden on screens too small for them are reached from the side panel instead.
          const keys = all.filter((key) => key.checkVisibility());
          return (
            keys.length > 0 &&
            keys.every((key) => {
              const face = key.closest(".tile-face").getBoundingClientRect(),
                box = key.getBoundingClientRect();
              return box.left >= face.left && box.right <= face.right && box.top >= face.top && box.bottom <= face.bottom;
            })
          );
        }),
      );
      // The primary screen touches three others: left, right and above.
      // Brightness and contrast, opened from the panel header: read on opening, sent while the slider moves.
      await inspector.getByRole("button", { name: "Brilho e contraste", exact: true }).click();
      const picture = inspector.locator(".picture");
      const brightness = picture.getByRole("slider", { name: "Brilho" });
      await brightness.waitFor();
      assert.equal(await brightness.getAttribute("aria-valuetext"), "64 / 100");
      assert.equal(await picture.getByRole("slider", { name: "Contraste" }).getAttribute("aria-valuetext"), "128 / 255");
      await brightness.focus();
      for (let step = 0; step < 3; step++) await page.keyboard.press("ArrowRight");
      await picture.locator(".fader-status").getByText("Brilho: confirmado pelo monitor.").waitFor();
      await shot("picture-levels", page.locator(".side"));
      assert.equal((await page.evaluate(() => window.api.readPicture("fixture:primary", "Panel 24"))).brightness.current, 67);
      await page.locator(".rail button").nth(3).click();
      await picture.getByText(/O HDR do Windows está ligado nesta tela/).waitFor();
      await picture.getByText("Sem leitura").first().waitFor();
      // HDR screen: the Windows SDR brightness, confirmed by reading Windows back.
      const sdr = picture.getByRole("slider", { name: "Brilho SDR" });
      assert.equal(await sdr.getAttribute("aria-valuetext"), "60 / 100");
      await sdr.focus();
      await page.keyboard.press("ArrowLeft");
      await picture.locator(".fader-status").getByText("Brilho SDR: confirmado pelo Windows.").waitFor();
      await shot("picture", page.locator(".side"));
      // All monitors: Together moves each brightness to the same share of its range.
      await page.locator(".rail .rail-all").click();
      const board = page.locator(".side .board");
      const together = board.getByRole("slider", { name: "Brilho de todos os monitores juntos" });
      await together.waitFor();
      assert.equal(await together.getAttribute("aria-valuetext"), "49 / 100");
      await board.getByRole("slider", { name: /Brilho SDR$/ }).waitFor();
      await together.focus();
      await page.keyboard.press("ArrowRight");
      await board.locator(".fader-status").getByText("Juntos: 2/2 monitores confirmaram.").waitFor();
      assert.equal((await page.evaluate(() => window.api.readPicture("fixture:primary", "Panel 24"))).brightness.current, 50);
      assert.equal(await page.locator(".tile[data-selected]").count(), 0);
      await shot("board", page.locator(".side"));
      await page.locator(".rail button").nth(1).click();
      await inspector.getByRole("button", { name: "Brilho e contraste", exact: true }).click();
      assert.equal(await inspector.locator(".picture").count(), 0);
      await inspector.locator(".crossing").nth(2).waitFor();
      assert.equal(await page.locator(".crossing-line").count(), 3);
      await shot("monitors");
      await shot("panel", page.locator(".side"));
      await tab(1);
      await shot("profiles");
      await tab(2);
      await page.locator(".target-row").nth(3).waitFor();
      await shot("diagnostics");
      await testAwake(page, (name, locator) => shot(name, locator));
      await testCoffee(page, (name, locator) => shot(name, locator));
      await testShortcuts(page, (name, locator) => shot(name, locator));
      await openSettings(page, "Geral");
      await page.locator(".settings-page").evaluate((pane) => pane.scrollTo(0, 0));
      await shot("settings");
      // Each page of Settings, for the visual review.
      for (const [name, file] of [
        ["Telas", "screens"],
        ["Atalhos", "shortcuts"],
        ["Manter acordado", "awake"],
        ["Sincronização", "sync"],
        ["Teclado e mouse", "input"],
        ["Área de transferência", "clipboard"],
      ]) {
        await openSettings(page, name);
        await shot(`settings-${file}`);
      }
      await testSettingsSearch(page, (name, locator) => shot(name, locator));
      await testBackToDefault(page, (name, locator) => shot(name, locator));
      await testAbout(page, (name, locator) => shot(name, locator));
      await page.getByRole("button", { name: "English", exact: true }).click();
      await page.locator(".tab[aria-current=page]").getByText("Settings", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Português do Brasil" }).click();
      const themes = page.getByRole("group", { name: "Tema" });
      const other = theme === "light" ? "dark" : "light";
      await themes.getByRole("button", { name: other === "dark" ? "Escuro" : "Claro", exact: true }).click();
      await page.waitForFunction((expected) => getComputedStyle(document.documentElement).colorScheme === expected, other);
      await themes.getByRole("button", { name: "Sistema", exact: true }).click();
      await page.waitForFunction((expected) => getComputedStyle(document.documentElement).colorScheme === expected, theme);
      await tab(0);
      await page.setViewportSize({ width: 620, height: 760 });
      assert.ok(await page.locator(".split").evaluate((view) => view.scrollWidth <= view.clientWidth));
      await shot("narrow");
      await openSettings(page, "Telas");
      assert.ok(await page.locator(".settings-nav").evaluate((nav) => nav.scrollWidth >= nav.clientWidth && getComputedStyle(nav).display === "flex"));
      await shot("settings-narrow");
      await testNarrowSearch(page, (name, locator) => shot(name, locator));
    }
    await page.evaluate(() => setTimeout(() => window.close(), 0));
    assert.equal((await Promise.race([exit, deadline]))[0], 0);
    console.log(`${dev ? "dev" : packaged ? "packaged" : "build"}: ${theme}, ${scenario}, IPC and normal exit OK`);
  } catch (error) {
    await failPage?.screenshot({ path: `validation/fail-${scenario}-${theme}.png` }).catch(() => {});
    throw error;
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true });
      await exit;
    }
  }
}

try {
  await mkdir("validation", { recursive: true });
  await openAndClose("light");
  if (!live) await openAndClose("dark");
  if (!live && !dev && !packaged) {
    await openAndClose("light", "empty");
    await openAndClose("dark", "error");
    await openAndClose("dark", "unchanged");
    await openAndClose("light", "ports-unavailable");
    await openAndClose("light", "partial-after-switch");
    await openAndClose("dark", "partial-after-switch");
    await openAndClose("dark", "removed-after-switch");
    await openAndClose("light", "input-conflict");
    await openAndClose("dark", "input-conflict");
    await openAndClose("dark", "input-code-only");
    await openAndClose("light", "port-cache");
    await openAndClose("dark", "port-cache");
    await openAndClose("light", "verified-dp");
    await openAndClose("dark", "verified-dp");
    await openAndClose("light", "quick");
    await openAndClose("dark", "quick");
    await openAndClose("light", "comeback");
    await openAndClose("dark", "comeback");
    await openAndClose("light", "built-in");
    await openAndClose("dark", "built-in");
    await openAndClose("light", "usb");
    await openAndClose("dark", "usb");
    await openAndClose("light", "first-use");
    await openAndClose("dark", "first-use");
  }
  if (!live) {
    await openAndClose("light", "input-unverified");
    await openAndClose("dark", "input-unverified");
  }
} finally {
  await rm(profile, { recursive: true, force: true, maxRetries: 5 });
}
