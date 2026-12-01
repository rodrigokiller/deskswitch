import assert from "node:assert/strict";
import { test } from "node:test";
import { provenInputs, provenSeeds } from "./provenInputs";
import { effectivePorts, isMonitorInputs, ownInputs, unseenInput, withInputs } from "./monitorInputs";

const samsung = { id: "path-dp", name: "LS27A600U", physical: "SAM:HNMX200072", connector: 10, pathKnown: true };

test("the bench Samsung has its three proven inputs on DisplayPort, straight or over USB-C, and nowhere else", () => {
  const own = provenInputs(samsung)!;
  assert.deepEqual(
    own.inputs.map(({ code, label }) => [code, label]),
    [
      [15, "DisplayPort"],
      [27, "USB-C"],
      [5, "HDMI"],
    ],
  );
  // In place of its list, which advertises 1 and 3: those are never offered.
  assert.deepEqual(effectivePorts(own, [1, 3]), [15, 27, 5]);
  // Proven already: no key of it shows as typed and never read.
  for (const { code } of own.inputs) assert.equal(unseenInput(own, code), false);
  // In the shape the store and the page accept.
  assert.deepEqual(ownInputs(JSON.parse(JSON.stringify(own))), own);
  assert.deepEqual(provenInputs({ ...samsung, connector: 18 }), own);
  assert.equal(provenInputs({ ...samsung, connector: 5 }), undefined);
  assert.equal(provenInputs({ ...samsung, physical: "SAM:HNMX200073" }), undefined);
  assert.equal(provenInputs({ ...samsung, name: "LS27A600" }), undefined);
  assert.equal(provenInputs({ name: "LS27A600U", connector: 10 }), undefined);
});

test("proven inputs are given to a monitor once, and never over what its owner declared or removed", () => {
  const other = { id: "path-b", name: "Panel 24", physical: "TST:PANEL24A", connector: 10, pathKnown: true };
  const seeds = provenSeeds([other, samsung], [], []);
  assert.deepEqual(
    seeds.map((seed) => seed.target.id),
    ["path-dp"],
  );
  const saved = withInputs([], samsung, seeds[0]!.own);
  assert.equal(saved.every(isMonitorInputs), true);
  // Saved: nothing more to give, on this cable or another.
  assert.deepEqual(provenSeeds([samsung], saved, []), []);
  assert.deepEqual(provenSeeds([{ ...samsung, id: "path-usbc", connector: 18 }], saved, []), []);
  // The owner's own declaration stands, whatever it says.
  const mine = withInputs([], samsung, { replace: true, inputs: [{ code: 15, label: "Desktop" }] });
  assert.deepEqual(provenSeeds([samsung], mine, []), []);
  // Given before and removed by the owner since: it stays removed.
  assert.deepEqual(provenSeeds([samsung], [], ["SAM:HNMX200072"]), []);
  // A monitor Windows lists without a usable path is left alone.
  assert.deepEqual(provenSeeds([{ ...samsung, pathKnown: false }], [], []), []);
});
