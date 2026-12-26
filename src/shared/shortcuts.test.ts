import assert from "node:assert/strict";
import { test } from "node:test";
import { appShortcutActions, defaultAppShortcuts, legacyProfileShortcut, normalizeShortcut, shortcutFromKeys, shortcutKeys, shortcutMatches, yieldedDefaults } from "./shortcuts";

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

test("every action has a default that is a stored spelling or none", () => {
  assert.deepEqual(Object.keys(defaultAppShortcuts).sort(), [...appShortcutActions].sort());
  for (const accelerator of Object.values(defaultAppShortcuts)) if (accelerator) assert.equal(normalizeShortcut(accelerator), accelerator);
  assert.equal(new Set(Object.values(defaultAppShortcuts).filter(Boolean)).size, 4);
});

test("a default nobody chose gives way to a profile that already had the combination", () => {
  const profiles = ["Ctrl+Alt+Shift+C", undefined, "Ctrl+Alt+Shift+0"];
  assert.deepEqual(
    yieldedDefaults(defaultAppShortcuts, () => false, profiles),
    ["quick", "coffee"],
  );
  assert.deepEqual(
    yieldedDefaults(defaultAppShortcuts, (action) => action === "coffee", profiles),
    ["quick"],
  );
  assert.deepEqual(
    yieldedDefaults({ ...defaultAppShortcuts, coffee: null }, () => false, ["Ctrl+Alt+Shift+C"]),
    [],
  );
});

test("a search finds a shortcut by words of its name or by its keys", () => {
  const coffee = ["Hora do Café", "Ctrl+Alt+Shift+C"] as const;
  for (const query of ["", "  ", "cafe", "CAFÉ hora", "ctrl+alt", "Ctrl Shift C", "c", "hora shift"]) assert.equal(shortcutMatches(...coffee, query), true, query);
  for (const query of ["home", "win", "cafe ctrl+p", "x"]) assert.equal(shortcutMatches(...coffee, query), false, query);
  assert.equal(shortcutMatches("Trazer as telas", "Ctrl+Super+num3", "win num"), true);
  // One character is a key, not a letter of the name: "c" finds the C key only.
  assert.equal(shortcutMatches("Trazer as telas para este computador", "Ctrl+Alt+Shift+Home", "ctrl shift c"), false);
  assert.equal(shortcutMatches("Abrir o painel rápido", "Ctrl+Alt+Shift+0", "0"), true);
  assert.equal(shortcutMatches("Trazer as telas", "Ctrl+Super+num3", "num 3"), true);
  assert.equal(shortcutMatches("Abrir o DeskSwitch", null, "ctrl"), false);
  assert.equal(shortcutMatches("Abrir o DeskSwitch", null, "abrir desk"), true);
  // A name typed in full finds its shortcut, small words and all; a letter inside a word still does not.
  assert.equal(shortcutMatches("Abrir o DeskSwitch", null, "Abrir o DeskSwitch"), true);
  assert.equal(shortcutMatches("Trazer só o teclado e o mouse", "Ctrl+Alt+Shift+End", "trazer so o teclado e o mouse"), true);
  assert.equal(shortcutMatches("Hora do Café", "Ctrl+Alt+Shift+C", "o"), false);
});

test("profiles saved with a digit keep their Ctrl+Alt+Shift shortcut", () => {
  assert.equal(legacyProfileShortcut(3), "Ctrl+Alt+Shift+3");
  assert.equal(legacyProfileShortcut("Ctrl+Alt+Shift+3"), "Ctrl+Alt+Shift+3");
  for (const refused of [0, 10, 2.5, "3"]) assert.equal(legacyProfileShortcut(refused), null);
});
