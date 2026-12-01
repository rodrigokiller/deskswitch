import assert from "node:assert/strict";
import { test } from "node:test";
import { effectivePorts, entryInputs, inputsFor, isMonitorInputs, markSeen, ownInputs, ownLabel, unseenInput, withInputs, type MonitorInputs, type OwnInputs } from "./monitorInputs";
import { inputReading, reconcile, withReading, type DisplayTarget } from "./monitor";

const own: OwnInputs = {
  replace: true,
  inputs: [
    { code: 6, label: "DisplayPort", seenAt: 10 },
    { code: 27, label: "USB-C" },
  ],
};
const target = (patch: Partial<DisplayTarget> = {}): DisplayTarget => ({ id: "path-a", name: "Panel 24", pathKnown: true, source: "TEST1", bounds: null, connector: 5, rotation: 1, hz: 60, ...patch });

test("declared inputs are kept only in shape: a code and a name each, none repeated", () => {
  assert.deepEqual(ownInputs(JSON.parse(JSON.stringify(own))), own);
  const bad = (inputs: unknown, replace: unknown = true) => assert.equal(ownInputs({ replace, inputs }), null);
  bad([]);
  bad("x");
  bad([{ code: 6, label: "DP" }], "yes");
  bad([{ code: 0, label: "DP" }]);
  bad([{ code: 256, label: "DP" }]);
  bad([{ code: 6, label: "" }]);
  bad([{ code: 6, label: " DP" }]);
  bad([{ code: 6, label: "x".repeat(25) }]);
  bad([{ code: 6, label: "a\u0000b" }]);
  bad([{ code: 6, label: "DP", seenAt: "now" }]);
  bad([
    { code: 6, label: "DP" },
    { code: 6, label: "Outra" },
  ]);
  bad([
    { code: 6, label: "DP" },
    { code: 7, label: "dp" },
  ]);
  bad(Array.from({ length: 17 }, (_, index) => ({ code: index + 1, label: `E${index}` })));
  // Nothing rides along with what is kept.
  assert.deepEqual(ownInputs({ replace: false, inputs: [{ code: 5, label: "HDMI", extra: 1 }], other: 2 }), { replace: false, inputs: [{ code: 5, label: "HDMI" }] });
  assert.equal(isMonitorInputs({ path: "p", name: "n", ...own }), true);
  assert.equal(isMonitorInputs({ path: "p", name: "n", ...own, other: 1 }), false);
  assert.equal(isMonitorInputs({ path: "p", name: "n", replace: true, inputs: [{ code: 5, label: "HDMI", extra: 1 }] }), false);
  assert.equal(isMonitorInputs({ path: "", name: "n", ...own }), false);
});

test("a monitor is found by its physical key under any path, and by path and model without one", () => {
  const keyed: MonitorInputs = { path: "old-path", name: "Panel 24", physical: "TST:A1", ...own };
  const plain: MonitorInputs = { path: "PATH-B", name: "Old 19", ...own };
  const list = [keyed, plain];
  assert.equal(inputsFor(list, target({ id: "new-path", physical: "TST:A1" })), keyed);
  assert.equal(inputsFor(list, target({ id: "old-path", physical: "TST:OTHER" })), undefined);
  assert.equal(inputsFor(list, target({ id: "path-b", name: "Old 19" })), plain);
  assert.equal(inputsFor(list, target({ id: "path-b", name: "Other" })), undefined);
  // Saving replaces the monitor's entry under its present path; saving nothing removes it.
  const saved = withInputs(list, target({ id: "new-path", physical: "TST:A1" }), { replace: false, inputs: [{ code: 5, label: "HDMI" }] });
  assert.deepEqual(saved, [plain, { path: "new-path", name: "Panel 24", physical: "TST:A1", replace: false, inputs: [{ code: 5, label: "HDMI" }] }]);
  assert.deepEqual(withInputs(saved, target({ id: "x", physical: "TST:A1" }), null), [plain]);
  assert.equal(saved.every(isMonitorInputs), true);
});

test("the owner's inputs stand in place of the monitor's list or come after it", () => {
  assert.deepEqual(effectivePorts(own, [1, 3]), [6, 27]);
  assert.deepEqual(effectivePorts({ ...own, replace: false }, [15, 6]), [15, 6, 27]);
  assert.equal(ownLabel(own, 27), "USB-C");
  assert.equal(ownLabel(own, 15), undefined);
  assert.equal(ownLabel(undefined, 27), undefined);
  assert.equal(unseenInput(own, 27), true);
  assert.equal(unseenInput(own, 6), false);
  assert.equal(unseenInput(own, 15), false);
});

test("an input is marked as read once, when the monitor is found on it", () => {
  assert.equal(markSeen(own, 6, 99), null);
  assert.equal(markSeen(own, 15, 99), null);
  const marked = markSeen(own, 27, 99)!;
  assert.deepEqual(marked.inputs[1], { code: 27, label: "USB-C", seenAt: 99 });
  assert.equal(own.inputs[1]!.seenAt, undefined);
  assert.equal(markSeen(marked, 27, 100), null);
});

test("with declared inputs, a monitor's keys and gate follow them and not its contradicted list", () => {
  // The monitor advertises VGA and DVI and reads 6: by its own evidence, nothing may be switched.
  const plain = withReading(reconcile([], [target()])[0]!, inputReading(6, [1, 3], 1));
  assert.deepEqual(entryInputs(plain), { ports: [1, 3], issue: "inputConflict", own: undefined });
  const declared = withReading(reconcile([], [target({ own })])[0]!, inputReading(6, [1, 3], 1));
  assert.deepEqual(entryInputs(declared), { ports: [6, 27], issue: null, own });
  // Found on an input nobody declared: nothing is sent until the owner adds it.
  assert.equal(entryInputs(withReading(declared, inputReading(5, [1, 3], 2))).issue, "inputUnverified");
  // A read that failed says nothing against the declared inputs.
  assert.equal(entryInputs(withReading(declared, inputReading(null, [1, 3], 3))).issue, null);
  // After the monitor's list instead of in its place.
  const added = withReading(reconcile([], [target({ own: { ...own, replace: false } })])[0]!, inputReading(15, [15, 17], 1));
  assert.deepEqual(entryInputs(added).ports, [15, 17, 6, 27]);
  // The bench Samsung keeps its own proven path.
  const samsung = withReading(declared, { ...inputReading(27, [1, 3], 4), verifiedSamsungInputs: true });
  assert.equal(entryInputs(samsung).own, undefined);
});
