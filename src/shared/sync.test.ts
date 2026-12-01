import assert from "node:assert/strict";
import { test } from "node:test";
import { peerState } from "./sync";

const monitor = { physical: "SAM:HNMX200072", model: "LS27A600U", input: 27, inputs: [15, 27, 5] };
const state = (extra: Record<string, unknown>) => peerState({ monitors: [{ ...monitor, ...extra }], computers: [], at: 1 })?.monitors[0];

test("a paired computer's names for a monitor's inputs are kept when in shape, and dropped whole otherwise", () => {
  const labels = [
    { input: 15, label: "Desktop" },
    { input: 27, label: "Notebook" },
  ];
  assert.deepEqual(state({ labels })?.labels, labels);
  assert.equal(state({ labels: [{ input: 15, label: "" }] })?.labels, undefined);
  assert.equal(state({ labels: [{ input: 300, label: "x" }] })?.labels, undefined);
  assert.equal(state({})?.labels, undefined);
});

test("a paired computer before 0.39.0 marks the one monitor whose inputs it knew by name: the names are kept for it", () => {
  assert.deepEqual(state({ verified: true })?.labels, [
    { input: 15, label: "DisplayPort" },
    { input: 27, label: "USB-C" },
    { input: 5, label: "HDMI" },
  ]);
  // Names it sends itself come first, and the mark is not passed on.
  assert.deepEqual(state({ verified: true, labels: [{ input: 15, label: "Mesa" }] })?.labels, [{ input: 15, label: "Mesa" }]);
  assert.equal("verified" in state({ verified: true })!, false);
  assert.equal(state({ verified: "yes" })?.labels, undefined);
});
