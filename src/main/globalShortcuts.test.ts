import assert from "node:assert/strict";
import { test } from "node:test";
import { GlobalShortcuts } from "./globalShortcuts";

function fakeSystem(taken: string[] = []) {
  const keys = new Map<string, () => void>();
  return {
    keys,
    system: {
      register(key: string, callback: () => void) {
        if (taken.includes(key) || keys.has(key)) return false;
        keys.set(key, callback);
        return true;
      },
      unregister(key: string) {
        keys.delete(key);
      },
    },
  };
}

test("the first action keeps a combination; duplicates and combinations Windows refuses are reported", () => {
  const { keys, system } = fakeSystem(["Ctrl+Alt+Shift+2"]);
  const ran: string[] = [];
  const shortcuts = new GlobalShortcuts(system);
  const item = (id: string, accelerator: string) => ({ id, accelerator, run: () => ran.push(id) });
  assert.deepEqual(shortcuts.update([item("app:quick", "Ctrl+Alt+Shift+0"), item("profile:a", "Ctrl+Alt+Shift+0"), item("profile:b", "Ctrl+Alt+Shift+2"), item("profile:c", "Alt+Super+P")]), [
    "profile:a",
    "profile:b",
  ]);
  keys.get("Ctrl+Alt+Shift+0")!();
  keys.get("Alt+Super+P")!();
  assert.deepEqual(ran, ["app:quick", "profile:c"]);
  // Rebinding moves the combination; the old callback no longer runs anything.
  const old = keys.get("Alt+Super+P")!;
  assert.deepEqual(shortcuts.update([item("app:quick", "Ctrl+Alt+Shift+0"), item("profile:c", "Ctrl+F9")]), []);
  old();
  keys.get("Ctrl+F9")!();
  assert.deepEqual(ran, ["app:quick", "profile:c", "profile:c"]);
  assert.deepEqual([...keys.keys()].sort(), ["Ctrl+Alt+Shift+0", "Ctrl+F9"]);
});

test("recording pauses every shortcut and the pause ends on its own; close releases everything", async () => {
  const { keys, system } = fakeSystem();
  const shortcuts = new GlobalShortcuts(system);
  shortcuts.update([{ id: "app:quick", accelerator: "Ctrl+Alt+Shift+0", run: () => {} }]);
  shortcuts.pause(true, 50);
  assert.equal(keys.size, 0);
  assert.deepEqual(shortcuts.refusedIds(), []);
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(keys.size, 1);
  shortcuts.close();
  shortcuts.close();
  assert.equal(keys.size, 0);
  assert.deepEqual(shortcuts.update([{ id: "app:quick", accelerator: "Ctrl+Alt+Shift+0", run: () => {} }]), ["app:quick"]);
  assert.equal(keys.size, 0);
});
