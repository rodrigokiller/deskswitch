import assert from "node:assert/strict";
import { test } from "node:test";
import { aboutText, diagnosticLines, windowsName, type AboutInfo, type DiagnosticFacts } from "./about";

test("Windows is named by its build", () => {
  assert.equal(windowsName("10.0.26200"), "Windows 11 · build 26200");
  assert.equal(windowsName("10.0.22000"), "Windows 11 · build 22000");
  assert.equal(windowsName("10.0.19045"), "Windows 10 · build 19045");
  assert.equal(windowsName("6.3.9600"), "Windows 6.3.9600");
  assert.equal(windowsName("10.0"), "Windows 10.0");
});

test("the copied details leave the settings folder out", () => {
  const info: AboutInfo = { version: "0.30.0", installed: true, electron: "44.0.0", chrome: "146.0.1", node: "24.1.0", windows: "10.0.26200", arch: "x64", data: "C:\\Users\\someone\\AppData" };
  assert.equal(aboutText(info, "Desktop"), "DeskSwitch 0.30.0\nWindows 11 · build 26200 · x64\nElectron 44.0.0 · Chromium 146.0.1 · Node 24.1.0\nComputer: Desktop");
  assert.equal(aboutText({ ...info, installed: false }, "").split("\n")[0], "DeskSwitch 0.30.0 (dev)");
  assert.ok(!aboutText(info, "Desktop").includes("someone"));
});

test("the diagnostic says what each part of the app knows, one block each", () => {
  const facts: DiagnosticFacts = {
    monitors: [
      { model: "LG HDR 4K", alias: "Meio", connector: 2, input: 15, ports: [15, 17, 27], own: true, computers: [{ input: 15, computer: "Desktop" }], mappingIssue: false, stale: false, hdr: true },
      { model: "Panel", alias: null, connector: 0, input: null, ports: [], own: false, computers: [], mappingIssue: true, stale: true, hdr: false },
    ],
    sync: { enabled: true, peers: [{ name: "Notebook", online: true, version: "0.39.0", input: true, clipboard: false }] },
    input: { mode: "both", follow: true, neighbors: [{ name: "Notebook", side: "right" }], state: "idle", problem: null, rivals: [], portals: ["Notebook (Panel)"] },
    lock: { available: true, state: "stopped", version: "1.0.0", problem: "removed", code: 2 },
    clipboard: { mode: "both", problem: null },
    usb: { following: "Keychron Link", present: true, deskhop: false, devices: [{ name: "Keychron Link", key: "VID_3434&PID_D030" }] },
  };
  assert.deepEqual(diagnosticLines(facts), [
    "Monitors: 2",
    '  LG HDR 4K "Meio" · connector 2 · input 15 · inputs 15, 17, 27 (declared) · computers 15 Desktop · HDR',
    "  Panel · connector 0 · input unknown · inputs none · path unclear · listing again",
    "Sync: on · paired: 1",
    "  Notebook · online · 0.39.0 · keyboard and mouse yes · clipboard no",
    "Keyboard and mouse: both · follow on · idle",
    "  sides: Notebook right · screens to: Notebook (Panel) · other programs: none",
    "Lock screen service: stopped 1.0.0 · last problem removed (Windows error 2)",
    "Clipboard: both",
    "USB follow: Keychron Link · here · DeskHop no",
    "USB devices: 1",
    "  Keychron Link (VID_3434&PID_D030)",
  ]);
});
