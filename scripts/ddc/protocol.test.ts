import assert from "node:assert/strict";
import test from "node:test";
import { benchSamsungSerial, locate, options, pinIdentity, singleTrial } from "./protocol";
import type { DisplayTarget } from "../../src/shared/monitor";

const args = ["--name", "TEST", "--serial", "123"];
const row = { name: "TEST", serial: "123", active: true, instance: "DISPLAY\\ABC1234\\A&B_0" };
const instance = pinIdentity([row], options(args));
const target: DisplayTarget = { id: "\\\\?\\DISPLAY#ABC1234#A&B#{abcd-1234}", name: "TEST", source: "DISPLAY3", pathKnown: true, connector: 10, bounds: null, hz: null, rotation: 1 };

test("read-only by default; no implicit direction, invalid inputs or write with VCP-only", () => {
  assert.equal(options(args).trial, null);
  for (const extra of [["--to", "17"], ["--once"], ["--once", "--from", "15", "--to", "15"], ["--once", "--from", "15", "--to", "256"], ["--once", "--from", "15", "--to", "17", "--vcp-only"]])
    assert.throws(() => options([...args, ...extra]));
  assert.deepEqual(options([...args, "--once", "--from", "15", "--to", "17"]).trial, { from: 15, to: 17 });
  assert.equal(
    singleTrial(null)(
      15,
      [17],
      () => true,
      () => assert.fail(),
    ),
    "read-only",
  );
});

test("requires a single exact active WMI identity and an unambiguous active PnP path, not DISPLAYn", () => {
  for (const rows of [[], [row, row], [{ ...row, serial: "0123" }], [{ ...row, active: false }], [{ ...row, name: "OTHER" }]]) assert.throws(() => pinIdentity(rows, options(args)));
  assert.equal(locate([{ ...target, source: "DISPLAY2" }], instance, row.name)?.source, "DISPLAY2");
  for (const paths of [[], [target, target], [target, { ...target, id: "other" }], [{ ...target, id: "other" }], [{ ...target, pathKnown: false }]])
    assert.equal(locate(paths, instance, row.name), null);
});

test("a lost path, unreadable/changed source or unadvertised destination blocks the write", () => {
  const trial = singleTrial({ from: 15, to: 17 });
  for (const current of [null, 17, 0x010f])
    assert.equal(
      trial(
        current,
        [17],
        () => true,
        () => assert.fail(),
      ),
      "precondition-failed",
    );
  assert.equal(
    trial(
      15,
      null,
      () => true,
      () => assert.fail(),
    ),
    "precondition-failed",
  );
  assert.equal(
    trial(
      15,
      [15],
      () => true,
      () => assert.fail(),
    ),
    "precondition-failed",
  );
  assert.equal(
    trial(
      15,
      [17],
      () => false,
      () => assert.fail(),
    ),
    "precondition-failed",
  );
});

test("BOOL false, true and indeterminate delivery all consume the single write; no rollback", () => {
  for (const result of [false, true, null]) {
    const trial = singleTrial({ from: 15, to: 17 });
    const calls: number[] = [];
    const run = () =>
      trial(
        15,
        [17],
        () => true,
        (value) => {
          calls.push(value);
          if (result === null) throw new Error("lost");
          return result;
        },
      );
    if (result === null) assert.throws(run);
    else assert.equal(run(), result ? "api-true" : "api-false");
    assert.equal(run(), "already-attempted");
    assert.deepEqual(calls, [17]);
  }
});

test("a code outside the advertised list goes only to the bench Samsung, once, from the input read first", () => {
  const samsung = ["--name", "LS27A600U", "--serial", benchSamsungSerial];
  for (const extra of [["--unadvertised"], ["--unadvertised", "--vcp-only"]]) assert.throws(() => options([...samsung, ...extra]));
  assert.throws(() => options([...args, "--once", "--from", "15", "--to", "5", "--unadvertised"]));
  const config = options([...samsung, "--once", "--from", "15", "--to", "5", "--unadvertised"]);
  assert.equal(config.unadvertised, true);
  const writes: number[] = [];
  const write = (value: number) => (writes.push(value), true);
  assert.equal(
    singleTrial(config.trial, config.unadvertised)(27, [1, 3], () => true, write),
    "precondition-failed",
  );
  const trial = singleTrial(config.trial, config.unadvertised);
  assert.equal(
    trial(15, [1, 3], () => true, write),
    "api-true",
  );
  assert.equal(
    trial(15, [1, 3], () => true, write),
    "already-attempted",
  );
  assert.deepEqual(writes, [5]);
  // Without the exception the same code stays refused.
  assert.equal(
    singleTrial(config.trial)(15, [1, 3], () => true, write),
    "precondition-failed",
  );
});
