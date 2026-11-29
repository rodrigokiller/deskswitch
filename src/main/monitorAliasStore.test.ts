import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { MonitorAliasStore } from "./monitorAliasStore";
import { monitorNames } from "../shared/monitorAlias";

test("local names survive reopening and logical renumbering but never match just a model, ordinal or transient ID", async () => {
  const folder = await mkdtemp(join(tmpdir(), "deskswitch-names-"));
  try {
    const store = new MonitorAliasStore(folder);
    assert.deepEqual(await store.list(), []);
    await Promise.all([store.save("path-A", "Twin", "  Principal  "), store.save("path-B", "Twin", "Retrato")]);
    const reopened = new MonitorAliasStore(folder);
    const names = monitorNames(await reopened.list());
    assert.equal(names.forTarget({ id: "PATH-A", name: "Twin", pathKnown: true }), "Principal");
    assert.equal(names.forAssignment({ path: "path-B", name: "Twin" }), "Retrato");
    assert.equal(names.forTarget({ id: "path-A", name: "Twin", pathKnown: false }), "Twin");
    assert.equal(names.forTarget({ id: "path-X", name: "Twin", pathKnown: true }), "Twin");
    assert.equal(names.forTarget({ id: "path-A", name: "Other", pathKnown: true }), "Other");
    await assert.rejects(reopened.save("path-A", "Twin", "a".repeat(65)));
    await assert.rejects(reopened.save("path-A", "Twin", "A\nB"));
    await reopened.save("path-A", "Twin", "  ");
    await reopened.save("path-B", "Twin", "Twin");
    assert.deepEqual(await reopened.list(), []);
    assert.deepEqual(await readdir(folder), ["monitor-aliases.json"]);
    const file = join(folder, "monitor-aliases.json");
    await writeFile(file, "broken");
    await assert.rejects(reopened.save("path-B", "Twin", "New"));
    assert.equal(await readFile(file, "utf8"), "broken");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
