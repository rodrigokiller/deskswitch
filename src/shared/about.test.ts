import assert from "node:assert/strict";
import { test } from "node:test";
import { aboutText, windowsName, type AboutInfo } from "./about";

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
