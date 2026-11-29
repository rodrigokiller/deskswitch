import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ProfileStore } from "./profileStore";
test("local profiles serialize saves, reopen, edit and delete without replacing corrupt files", async () => {
  const folder = await mkdtemp(join(tmpdir(), "deskswitch-profiles-"));
  try {
    const store = new ProfileStore(folder),
      profile = { id: "a", name: "Local", targets: [{ path: "test", name: "Test", input: 15 }] };
    assert.deepEqual(await store.list(), []);
    await Promise.all([store.change("save", profile), store.change("save", { ...profile, id: "b" })]);
    const reopened = new ProfileStore(folder);
    assert.equal((await reopened.list()).length, 2);
    await reopened.change("save", { ...profile, name: "Edited" });
    await reopened.change("remove", "b");
    assert.deepEqual(await reopened.list(), [{ ...profile, name: "Edited" }]);
    await reopened.change("save", { ...profile, shortcut: 9 });
    // A digit from an older list is read as its combination, and the same combination cannot go to two profiles.
    assert.equal((await reopened.list())[0]?.shortcut, "Ctrl+Alt+Shift+9");
    await assert.rejects(reopened.change("save", { ...profile, id: "duplicate", shortcut: "shift+alt+ctrl+9" }), /already assigned/);
    await reopened.change("save", { ...profile, shortcut: "Alt+Super+P" });
    assert.equal((await reopened.list())[0]?.shortcut, "Alt+Super+P");
    await assert.rejects(reopened.change("save", { ...profile, shortcut: "Shift+P" }));
    await assert.rejects(reopened.change("save", {}));
    const file = join(folder, "input-profiles.json");
    await writeFile(file, "broken");
    await assert.rejects(reopened.change("save", profile));
    assert.equal(await readFile(file, "utf8"), "broken");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
