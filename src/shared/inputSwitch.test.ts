import assert from "node:assert/strict";
import { test } from "node:test";
import { declaredReadDelays, declaredWaitMs, requestSwitch, validInput, verificationWaitMs, verifySwitch } from "./inputSwitch";
import { inputReading, type Reading } from "./monitor";

const reading: Reading = { input: 17, advertised: [15, 17], at: 1, issue: null };
const forbidden = () => assert.fail("unexpected hardware call");
test("an advertised list without a valid fresh input never reaches the native write", () => {
  for (const raw of [null, 0, 0x1100]) {
    for (const wanted of [1, 3])
      assert.equal(
        requestSwitch(wanted, inputReading(raw, [1, 3], 1), () => true, forbidden),
        "inputUnverified",
      );
  }
  assert.equal(
    requestSwitch(
      3,
      inputReading(1, [1, 3], 1),
      () => true,
      () => true,
    ),
    "sentUnconfirmed",
  );
});
test("a contradiction between the raw input and advertised set cannot send or confirm a switch", () => {
  const mismatch: Reading = { input: 6, advertised: [1, 3], issue: null, at: 1 };
  for (const wanted of [1, 3, 6, 15])
    assert.equal(
      requestSwitch(wanted, mismatch, () => true, forbidden),
      "inputConflict",
    );
});
test("only an identified target and an advertised, non-current input allow a write", () => {
  for (const value of [0, -1, 256, 1.1, "15", null, NaN]) assert.equal(validInput(value), false);
  assert.equal(
    requestSwitch(0, reading, () => true, forbidden),
    "unsupportedInput",
  );
  assert.equal(
    requestSwitch(15, reading, () => false, forbidden),
    "missingTarget",
  );
  assert.equal(
    requestSwitch(17, reading, () => true, forbidden),
    "alreadyActive",
  );
  assert.equal(
    requestSwitch(18, reading, () => true, forbidden),
    "unsupportedInput",
  );
  assert.equal(
    requestSwitch(15, { ...reading, advertised: null }, () => true, forbidden),
    "noPorts",
  );
});

test("delivery attempts exactly one write and can never confirm it", () => {
  for (const delivered of [true, false]) {
    let writes = 0;
    const result = requestSwitch(
      15,
      reading,
      () => true,
      () => {
        writes++;
        return delivered;
      },
    );
    assert.equal(result, delivered ? "sentUnconfirmed" : "writeFailed");
    assert.equal(writes, 1);
  }
});

async function observe(samples: (number | null | "missingTarget")[], expected: string) {
  let time = 0;
  const instants: number[] = [];
  const status = await verifySwitch(
    15,
    () => {
      instants.push(time);
      return samples[instants.length - 1] ?? null;
    },
    async (delay) => {
      time += delay;
    },
  );
  assert.equal(status, expected);
  assert.ok(time <= verificationWaitMs);
  return instants;
}

test("confirmation waits for settling and requires two consecutive target samples", async () => {
  assert.deepEqual(await observe([15, 15], "switchConfirmed"), [5000, 7500]);
  for (const first of [17, null, 0]) assert.deepEqual(await observe([first, 15, 15], "switchConfirmed"), [5000, 7500, 10000]);
});

test("a transient match cannot confirm and a consistent different input is not a transport failure", async () => {
  for (const samples of [
    [17, 17, 17],
    [15, 17, 17],
    [null, 17, 17],
  ])
    await observe(samples, "reportedOtherInput");
  for (const samples of [
    [17, 17, 15],
    [15, null, 15],
    [0, 0, 0],
    // Nothing in the input's byte: no input was named.
    [0x100, 0x100, 0x100],
    [null, null, null],
  ])
    await observe(samples, "sentUnconfirmed");
});

test("identity loss or an exception after delivery stops verification without a second write", async () => {
  assert.deepEqual(await observe(["missingTarget", 15, 15], "sentUnconfirmed"), [5000]);
  assert.deepEqual(await observe([15, "missingTarget", 15], "sentUnconfirmed"), [5000, 7500]);
  let calls = 0;
  assert.equal(
    await verifySwitch(
      15,
      () => {
        calls++;
        throw Error("disconnected");
      },
      async () => {},
    ),
    "sentUnconfirmed",
  );
  assert.equal(calls, 1);
});
test("a failed capability read never authorizes switching to a guessed port", () => {
  const state = { at: 1, input: 15, issue: null, advertised: null, portsUnavailable: true as const };
  assert.equal(
    requestSwitch(15, state, () => true, forbidden),
    "portsUnavailable",
  );
  assert.equal(
    requestSwitch(
      17,
      state,
      () => true,
      () => assert.fail("unexpected write"),
    ),
    "portsUnavailable",
  );
});

test("a switch among declared inputs is read sooner and for longer than one by the monitor's list", async () => {
  // Two answers in a row on the destination confirm it at 4 s, where the monitor's own list waits 7.5 s.
  let time = 0;
  const answers: (number | null)[] = [27, 27];
  const status = await verifySwitch(
    27,
    () => answers.shift() ?? null,
    async (delay) => {
      time += delay;
    },
    declaredReadDelays,
    true,
  );
  assert.equal(status, "switchConfirmed");
  assert.equal(time, 4000);
  // A monitor that stops answering is waited for through every reading, and the write is still never repeated.
  time = 0;
  assert.equal(
    await verifySwitch(
      27,
      () => null,
      async (delay) => {
        time += delay;
      },
      declaredReadDelays,
      true,
    ),
    "sentUnconfirmed",
  );
  assert.equal(time + 1100, declaredWaitMs);
  assert.ok(declaredWaitMs > verificationWaitMs);
});

test("declared readback tolerates missing responses without confirming across a different input", async () => {
  for (const [samples, expected] of [
    [[27, null, 27], "switchConfirmed"],
    [[27, 15, 27], "sentUnconfirmed"],
    [[null, 15, null], "sentUnconfirmed"],
  ] as const) {
    const readings = [...samples];
    assert.equal(
      await verifySwitch(
        27,
        () => readings.shift() ?? null,
        async () => {},
        [1, 1, 1],
        true,
      ),
      expected,
    );
  }
});

test("a switch is confirmed by the low byte of what the monitor answers", async () => {
  const answers = [0x0f11, 0x0f11];
  const status = await verifySwitch(
    17,
    () => answers.shift() ?? null,
    async () => {},
  );
  assert.equal(status, "switchConfirmed");
});
