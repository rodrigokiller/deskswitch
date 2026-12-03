import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { lockPipe, lockProtocol, lockRecord, lockRecordSize, lockServiceVersion, lockServiceView } from "./lockService";

const source = readFileSync(join(import.meta.dirname, "..", "..", "service", "DeskSwitchLockService.cs"), "utf8");

test("the app and the service agree on version, protocol, record size and pipe name", () => {
  assert.equal(/public const string Version = "([\d.]+)";/.exec(source)?.[1], lockServiceVersion);
  assert.equal(Number(/public const byte Protocol = (\d+);/.exec(source)?.[1]), lockProtocol);
  assert.equal(Number(/public const int RecordSize = (\d+);/.exec(source)?.[1]), lockRecordSize);
  assert.ok(source.includes('return "DeskSwitchLock." + session;'));
  assert.equal(lockPipe(3), "\\\\.\\pipe\\DeskSwitchLock.3");
});

test("each event is one record of twelve bytes, with every number inside what the service accepts", () => {
  const bytes = (event: Parameters<typeof lockRecord>[0]) => [...lockRecord(event)];
  assert.deepEqual(bytes({ k: "move", nx: 1, ny: 65535 }), [1, 0, 0, 0, 1, 0, 0, 0, 0xff, 0xff, 0, 0]);
  // Out of range, a move is brought to the edge rather than sent as it is.
  assert.deepEqual(bytes({ k: "move", nx: -40, ny: 70000 }), [1, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xff, 0, 0]);
  assert.deepEqual(bytes({ k: "button", button: "left", down: true }), [2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(bytes({ k: "button", button: "x2", down: false }), [2, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(bytes({ k: "wheel", delta: -120, horizontal: false }), [3, 0, 0, 0, 0x88, 0xff, 0xff, 0xff, 0, 0, 0, 0]);
  assert.deepEqual(bytes({ k: "wheel", delta: 99999, horizontal: true }), [3, 1, 0, 0, 0xe0, 0x2e, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(bytes({ k: "key", key: { vk: 0x41, scan: 0x1e, extended: false }, down: true }), [4, 1, 0x41, 0, 0x1e, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(bytes({ k: "key", key: { vk: 0x27, scan: 0x4d, extended: true }, down: false }), [4, 2, 0x27, 0, 0x4d, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(lockRecord({ k: "key", key: { vk: 999, scan: 9999, extended: true }, down: true }).length, lockRecordSize);
});

test("the view says the service is outdated only when one is installed with another version", () => {
  assert.deepEqual(lockServiceView(true, { state: "absent", version: null }, null, null), { available: true, state: "absent", version: null, outdated: false, busy: null, problem: null, code: null });
  // A Windows error code goes with a problem, never alone.
  assert.equal(lockServiceView(true, { state: "absent", version: null }, null, "failed", 1060).code, 1060);
  assert.equal(lockServiceView(true, { state: "absent", version: null }, null, null, 1060).code, null);
  assert.equal(lockServiceView(true, { state: "running", version: lockServiceVersion }, null, null).outdated, false);
  assert.equal(lockServiceView(true, { state: "running", version: "0.9.0" }, null, null).outdated, true);
  assert.equal(lockServiceView(true, { state: "stopped", version: "0.9.0" }, "installing", null).outdated, true);
  // A version that could not be read is not called old.
  assert.equal(lockServiceView(false, { state: "running", version: null }, null, "failed").outdated, false);
});
