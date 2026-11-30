import assert from "node:assert/strict";
import { test } from "node:test";
import { newerVersion, stagedFolders, stagedManifest } from "./stagedUpdate";

const sha512 = `${"A".repeat(86)}==`;
const good = { version: "0.32.0", file: "DeskSwitch-0.32.0-win.zip", size: 140_000_000, sha512, files: 148 };

test("a manifest is used only when every field is in shape", () => {
  assert.deepEqual(stagedManifest(good), good);
  assert.deepEqual(stagedManifest({ ...good, extra: true }), good);
  for (const broken of [
    null,
    "x",
    { ...good, version: "0.32" },
    { ...good, file: "../DeskSwitch.zip" },
    { ...good, file: "DeskSwitch.exe" },
    { ...good, size: 0 },
    { ...good, size: 2 * 1024 ** 3 },
    { ...good, files: 1.5 },
    { ...good, sha512: "abc" },
  ])
    assert.equal(stagedManifest(broken), null);
});

test("versions compare part by part", () => {
  assert.equal(newerVersion("0.32.0", "0.31.0"), true);
  assert.equal(newerVersion("0.31.10", "0.31.9"), true);
  assert.equal(newerVersion("1.0.0", "0.99.99"), true);
  assert.equal(newerVersion("0.31.0", "0.31.0"), false);
  assert.equal(newerVersion("0.30.3", "0.31.0"), false);
});

test("the next and old folders sit beside the installed one", () => {
  assert.deepEqual(stagedFolders("C:\\Users\\x\\AppData\\Local\\Programs\\DeskSwitch\\"), {
    next: "C:\\Users\\x\\AppData\\Local\\Programs\\DeskSwitch.next",
    old: "C:\\Users\\x\\AppData\\Local\\Programs\\DeskSwitch.old",
  });
});
