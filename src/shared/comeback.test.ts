import assert from "node:assert/strict";
import { test } from "node:test";
import { comebackChanges, homeInputs, presenceAway, presenceStep, present, type Presence } from "./comeback";

const walk = (idles: number[], start: Presence = present) => {
  let state = start;
  const events: string[] = [];
  for (const idle of idles) {
    const step = presenceStep(state, idle);
    state = step.state;
    if (step.event) events.push(step.event);
  }
  return { state, events };
};

test("leaving takes a minute untouched; coming back counts only after two minutes away, or a lock", () => {
  assert.deepEqual(walk([5, 30, 59]).events, []);
  assert.deepEqual(walk([5, 60, 65, 3]).events, ["left"]);
  assert.deepEqual(walk([5, 60, 125, 600, 2]).events, ["left", "back"]);
  assert.deepEqual(walk([60, 130, 2, 60, 130, 4]).events, ["left", "back", "left", "back"]);
  const locked = presenceAway(present);
  assert.equal(locked.event, "left");
  assert.deepEqual(walk([2], locked.state).events, ["back"]);
  assert.equal(presenceAway(walk([70]).state).event, null);
});

test("a monitor on another input is a change, unless someone asked for it or it did not answer", () => {
  const left = [
    { id: "asus", name: "VG27A", input: 15 },
    { id: "samsung", name: "S27A600U", input: 27 },
    { id: "iiyama", name: "G2730HSU", input: 15 },
  ];
  const now = new Map<string, number | null>([
    ["asus", 17],
    ["samsung", 15],
    ["iiyama", null],
  ]);
  assert.deepEqual(
    comebackChanges(left, now, () => false),
    [
      { id: "asus", name: "VG27A", from: 15, to: 17 },
      { id: "samsung", name: "S27A600U", from: 27, to: 15 },
    ],
  );
  assert.deepEqual(
    comebackChanges(left, now, (screen) => screen.id === "samsung").map((change) => change.id),
    ["asus"],
  );
  assert.deepEqual(
    comebackChanges(left, new Map([["asus", 15]]), () => false),
    [],
  );
});

test("home is the input named after this computer, or else the one shown when the owner left", () => {
  const targets = [
    { id: "asus", name: "VG27A" },
    { id: "samsung", name: "S27A600U" },
    { id: "iiyama", name: "G2730HSU" },
  ];
  const named = (id: string) => (id === "asus" ? 15 : null);
  assert.deepEqual(homeInputs(targets, named, [{ id: "samsung", name: "S27A600U", input: 27 }]), [
    { id: "asus", name: "VG27A", input: 15 },
    { id: "samsung", name: "S27A600U", input: 27 },
  ]);
  // A different model on the same path is another monitor.
  assert.deepEqual(
    homeInputs(targets, () => null, [{ id: "samsung", name: "Other", input: 27 }]),
    [],
  );
});
