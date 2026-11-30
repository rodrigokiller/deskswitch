import assert from "node:assert/strict";
import { test } from "node:test";
import { assignmentInputLabel, assignmentLevels, dueProfiles, hasInput, isProfile, listedProfiles, matchedEntry, profileAwakeManual, thisComputer } from "./profiles";
import { inputReading, reconcile, withReading, type DisplayTarget } from "./monitor";
const target: DisplayTarget = { id: "path-a", name: "Same model", pathKnown: true, source: "TEST1", bounds: null, connector: 5, rotation: 1, hz: 60 };
const assignment = { path: target.id, name: target.name, input: 17 };
test("saved assignments cannot turn unverified input codes into physical labels", () => {
  const entry = reconcile([], [target])[0]!;
  const assigned = { ...assignment, input: 3 };
  for (const raw of [null, 0, 6]) assert.equal(assignmentInputLabel(assigned, [withReading(entry, inputReading(raw, [1, 3], 1))]), "VCP 0x03");
  assert.equal(assignmentInputLabel(assigned, [withReading(entry, inputReading(1, [1, 3], 1))]), "DVI 1");
});
test("renumbering DISPLAY3 to DISPLAY2 preserves the profile target, not its former slot", () => {
  const previous = reconcile([], [{ ...target, source: "DISPLAY3" }]);
  const next = reconcile(previous, [
    { ...target, id: "other-path", source: "DISPLAY3" },
    { ...target, source: "DISPLAY2" },
  ]);
  assert.equal(matchedEntry(assignment, next)?.target.source, "DISPLAY2");
  assert.equal(
    matchedEntry(
      assignment,
      next.filter((entry) => entry.target.source === "DISPLAY3"),
    ),
    undefined,
  );
});
test("assignments require exactly one online match for the saved path and name", () => {
  const confirmed = reconcile([], [target])[0]!;
  assert.equal(matchedEntry(assignment, [confirmed]), confirmed);
  for (const entries of [
    [],
    [confirmed, confirmed],
    [{ ...confirmed, online: false }],
    [{ ...confirmed, target: { ...target, id: "path-b" } }],
    [{ ...confirmed, target: { ...target, name: "Changed" } }],
    [{ ...confirmed, target: { ...target, pathKnown: false } }],
  ])
    assert.equal(matchedEntry(assignment, entries), undefined);
});
test("profiles require a name and a valid unique input assignment per path", () => {
  const profile = { id: "a", name: "Work", targets: [assignment] };
  assert.ok(isProfile(profile));
  for (const broken of [
    { ...profile, name: "  " },
    { ...profile, targets: [] },
    { ...profile, targets: [assignment, assignment] },
    { ...profile, targets: [{ ...assignment, input: 256 }] },
  ])
    assert.equal(isProfile(broken), false);
});

test("a target may set picture levels, an input, or both; levels must be known controls in range", () => {
  const pictureOnly = { id: "n", name: "Night", targets: [{ path: target.id, name: target.name, levels: { brightness: 20, sdr: 10 } }] };
  assert.ok(isProfile(pictureOnly));
  assert.ok(isProfile({ ...pictureOnly, targets: [{ ...assignment, levels: { contrast: 128 } }] }));
  for (const levels of [{}, { brightness: -1 }, { brightness: 1.5 }, { sdr: 101 }, { volume: 30 }, { brightness: "20" }, [20], null])
    assert.equal(isProfile({ ...pictureOnly, targets: [{ path: target.id, name: target.name, levels }] }), false, JSON.stringify(levels));
  assert.equal(isProfile({ ...pictureOnly, targets: [{ path: target.id, name: target.name }] }), false);
  assert.deepEqual(assignmentLevels({ path: "p", name: "n", levels: { sdr: 10, brightness: 20 } }), [
    ["brightness", 20],
    ["sdr", 10],
  ]);
  assert.equal(hasInput(pictureOnly.targets[0]!), false);
  assert.equal(hasInput(assignment), true);
});

test("a profile may set Keep awake here and on paired computers, alone or with monitors", () => {
  const awake = [
    { computer: thisComputer, mode: "off" as const },
    { computer: "peer-1", name: "Notebook", mode: 120 as const },
  ];
  assert.ok(isProfile({ id: "w", name: "Notebook", targets: [], awake }));
  assert.ok(isProfile({ id: "w", name: "Notebook", targets: [assignment], awake: [{ computer: "peer-1", mode: "on" }] }));
  for (const broken of [
    [],
    [{ computer: "peer-1", mode: 45 }],
    [{ computer: "peer-1", mode: "always" }],
    [{ computer: "", mode: "on" }],
    [
      { computer: "peer-1", mode: "on" },
      { computer: "peer-1", mode: "off" },
    ],
    [{ computer: "peer-1", name: "", mode: "on" }],
    [{ computer: "peer-1", mode: "on", extra: true }],
    "on",
  ])
    assert.equal(isProfile({ id: "w", name: "Notebook", targets: [], awake: broken }), false, JSON.stringify(broken));
  assert.deepEqual(profileAwakeManual("off", 1000), { mode: "off" });
  assert.deepEqual(profileAwakeManual("on", 1000), { mode: "on" });
  assert.deepEqual(profileAwakeManual(30, 1000), { mode: "until", until: 1000 + 30 * 60_000 });
});

test("a scheduled profile is due when its time just passed on one of its days, never long after", () => {
  // 2026-11-29 is a Sunday.
  const at = (day: number, hours: number, minutes = 0, seconds = 0) => new Date(2026, 10, day, hours, minutes, seconds).getTime();
  const night = { id: "n", name: "Noite", targets: [assignment], schedule: { days: [0, 1, 2, 3, 4, 5, 6], at: 22 * 60 } };
  const work = { id: "w", name: "Trabalho", targets: [assignment], schedule: { days: [1, 2, 3, 4, 5], at: 9 * 60 } };
  const plain = { id: "p", name: "Sem hora", targets: [assignment] };
  assert.ok(isProfile(night) && isProfile(work));
  const due = (from: number, to: number) => dueProfiles([night, work, plain], from, to).map((item) => item.id);
  assert.deepEqual(due(at(29, 21, 59, 50), at(29, 22, 0, 10)), ["n"]);
  assert.deepEqual(due(at(29, 22, 0, 10), at(29, 22, 0, 30)), []);
  // Sunday 09:00 is not a work day; Monday is.
  assert.deepEqual(due(at(29, 8, 59, 50), at(29, 9, 0, 10)), []);
  assert.deepEqual(due(at(30, 8, 59, 50), at(30, 9, 0, 10)), ["w"]);
  // Asleep from 21:00 to 08:00: the night profile is not applied on waking.
  assert.deepEqual(due(at(29, 21), at(30, 8)), []);
  // Midnight: a look from 23:59:50 to 00:00:10 sees a 00:00 schedule of the new day.
  assert.deepEqual(dueProfiles([{ ...plain, schedule: { days: [1], at: 0 } }], at(29, 23, 59, 50), at(30, 0, 0, 10)).length, 1);
  for (const schedule of [
    { days: [], at: 60 },
    { days: [7], at: 60 },
    { days: [1, 1], at: 60 },
    { days: [1], at: 1440 },
    { days: [1], at: 1.5 },
    { days: [1], at: 60, extra: 1 },
  ])
    assert.equal(isProfile({ ...plain, schedule }), false, JSON.stringify(schedule));
});

test("with Keep awake hidden, a profile that only sets it is not listed", () => {
  const screen = { id: "a", targets: [{ path: "p", name: "n", input: 15 }] };
  const awakeOnly = { id: "b", targets: [] };
  assert.deepEqual(listedProfiles([screen, awakeOnly], false), [screen, awakeOnly]);
  assert.deepEqual(listedProfiles([screen, awakeOnly], true), [screen]);
});
