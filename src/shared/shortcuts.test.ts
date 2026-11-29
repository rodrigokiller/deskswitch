import assert from "node:assert/strict";
import { test } from "node:test";
import { legacyProfileShortcut, normalizeShortcut, shortcutFromKeys, shortcutKeys } from "./shortcuts";

test("combinations are stored in one spelling and need Ctrl, Alt or Win", () => {
  assert.equal(normalizeShortcut("shift+alt+ctrl+0"), "Ctrl+Alt+Shift+0");
  assert.equal(normalizeShortcut("Win+K"), "Super+K");
  assert.equal(normalizeShortcut("CommandOrControl+f5"), "Ctrl+F5");
  assert.equal(normalizeShortcut("Ctrl+num7"), "Ctrl+num7");
  assert.equal(normalizeShortcut("F13"), "F13");
  for (const refused of ["K", "Shift+K", "F5", "Ctrl+Alt", "Ctrl+Ctrl+K", "Ctrl+K+J", "Ctrl+", "Ctrl+Esc", "Ctrl+Plus", "", 5, null, "Ctrl+" + "K".repeat(70)])
    assert.equal(normalizeShortcut(refused), null, String(refused));
});

test("a key press turns into a combination by the physical key, whatever the layout", () => {
  const press = (code: string, mods: Partial<Record<"ctrlKey" | "altKey" | "shiftKey" | "metaKey", boolean>> = {}) =>
    shortcutFromKeys({ code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods });
  assert.equal(press("Digit0", { ctrlKey: true, altKey: true, shiftKey: true }), "Ctrl+Alt+Shift+0");
  assert.equal(press("KeyP", { metaKey: true, altKey: true }), "Alt+Super+P");
  assert.equal(press("ArrowUp", { ctrlKey: true }), "Ctrl+Up");
  assert.equal(press("Numpad3", { altKey: true }), "Alt+num3");
  assert.equal(press("F14"), "F14");
  assert.equal(press("KeyP"), null);
  assert.equal(press("ControlLeft", { ctrlKey: true }), null);
  assert.deepEqual(shortcutKeys("Ctrl+Super+num3"), ["Ctrl", "Win", "Num 3"]);
});

test("profiles saved with a digit keep their Ctrl+Alt+Shift shortcut", () => {
  assert.equal(legacyProfileShortcut(3), "Ctrl+Alt+Shift+3");
  assert.equal(legacyProfileShortcut("Ctrl+Alt+Shift+3"), "Ctrl+Alt+Shift+3");
  for (const refused of [0, 10, 2.5, "3"]) assert.equal(legacyProfileShortcut(refused), null);
});
