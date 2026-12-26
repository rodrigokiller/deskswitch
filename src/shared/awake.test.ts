import assert from "node:assert/strict";
import { test } from "node:test";
import {
  awakeOptionsChanged,
  awakeOptionsReset,
  awakeSettings,
  decide,
  defaultAwake,
  isAwakeManual,
  isAwakeSummary,
  liveManual,
  scheduleEnd,
  summary,
  untilClock,
  untilIn,
  type AwakeFacts,
} from "./awake";

const now = new Date(2026, 10, 29, 14, 0).getTime();
const desk: AwakeFacts = { now, running: [], onScreen: null, power: { battery: false, ac: true, percent: null } };
const laptop = (ac: boolean, percent: number): AwakeFacts => ({ ...desk, power: { battery: true, ac, percent } });

test("off by default; on, a timer and its end", () => {
  assert.equal(decide(defaultAwake, desk).active, false);
  assert.deepEqual(decide({ ...defaultAwake, manual: { mode: "on" } }, desk).reasons, ["manual"]);
  const timed = { ...defaultAwake, manual: untilIn(now, 60) };
  const state = decide(timed, desk);
  assert.equal(state.active, true);
  assert.equal(state.until, now + 3_600_000);
  assert.equal(decide(timed, { ...desk, now: now + 3_600_000 }).active, false);
  assert.deepEqual(liveManual(timed.manual, now + 3_600_000), { mode: "off" });
});

test("until a clock time means the next time the clock shows it", () => {
  assert.equal(new Date((untilClock(now, 18, 30) as { until: number }).until).getHours(), 18);
  assert.equal((untilClock(now, 18, 30) as { until: number }).until - now, 4.5 * 3_600_000);
  // 09:00 already passed today: tomorrow.
  assert.equal((untilClock(now, 9, 0) as { until: number }).until - now, 19 * 3_600_000);
});

test("a chosen program or this computer on screen keeps it awake on their own", () => {
  const programs = { ...defaultAwake, whilePrograms: true, programs: ["obs64.exe"] };
  assert.equal(decide(programs, desk).active, false);
  const running = decide(programs, { ...desk, running: ["explorer.exe", "obs64.exe"] });
  assert.deepEqual([running.active, running.program, running.reasons], [true, "obs64.exe", ["program"]]);
  assert.equal(decide({ ...programs, whilePrograms: false }, { ...desk, running: ["obs64.exe"] }).active, false);
  const screen = { ...defaultAwake, whileOnScreen: true, screenComputer: "Desktop" };
  assert.equal(decide(screen, { ...desk, onScreen: true }).active, true);
  assert.equal(decide(screen, { ...desk, onScreen: false }).active, false);
  assert.equal(decide(screen, { ...desk, onScreen: null }).active, false);
});

test("guards hold it back on battery, never on a desktop", () => {
  const on = { ...defaultAwake, manual: { mode: "on" as const } };
  assert.equal(decide(on, laptop(false, 19)).blocked, "battery");
  assert.equal(decide(on, laptop(false, 19)).active, false);
  assert.equal(decide(on, laptop(false, 20)).active, true);
  assert.equal(decide(on, laptop(true, 5)).active, true);
  assert.equal(decide({ ...on, batteryFloor: false }, laptop(false, 5)).active, true);
  assert.equal(decide({ ...on, onlyOnAC: true }, laptop(false, 90)).blocked, "unplugged");
  assert.equal(decide({ ...on, onlyOnAC: true }, desk).active, true);
  // Nothing asked for it: nothing to block.
  assert.equal(decide({ ...defaultAwake, onlyOnAC: true }, laptop(false, 90)).blocked, null);
});

test("stored and sent settings are checked field by field", () => {
  assert.deepEqual(awakeSettings(defaultAwake), defaultAwake);
  assert.deepEqual(awakeSettings({ ...defaultAwake, programs: ["OBS64.exe", "obs64.exe"] })?.programs, ["obs64.exe"]);
  for (const broken of [
    { ...defaultAwake, manual: { mode: "until" } },
    { ...defaultAwake, manual: { mode: "on", extra: 1 } },
    { ...defaultAwake, display: "yes" },
    { ...defaultAwake, programs: ["../evil.exe"] },
    { ...defaultAwake, programs: ["notepad"] },
    { ...defaultAwake, programs: Array.from({ length: 17 }, (_, index) => `p${index}.exe`) },
    { ...defaultAwake, screenComputer: " " },
    null,
  ])
    assert.equal(awakeSettings(broken), null, JSON.stringify(broken));
  assert.ok(isAwakeManual({ mode: "until", until: now }));
  assert.equal(isAwakeManual({ mode: "until", until: -1 }), false);
  const sent = summary({ ...defaultAwake, manual: untilIn(now, 30) }, decide({ ...defaultAwake, manual: untilIn(now, 30) }, desk), now);
  assert.ok(isAwakeSummary(sent));
  assert.equal(isAwakeSummary({ ...sent, reasons: ["hack"] }), false);
});

test("set hours keep it awake on the chosen days, past midnight too, and say when they end", () => {
  // 2026-11-29 is a Sunday; 2026-12-04 a Friday.
  const at = (month: number, day: number, hours: number, minutes = 0) => new Date(2026, month, day, hours, minutes).getTime();
  const weekdays = { days: [1, 2, 3, 4, 5], from: 9 * 60, to: 18 * 60 };
  assert.equal(scheduleEnd(weekdays, at(10, 30, 8, 59)), null);
  assert.equal(scheduleEnd(weekdays, at(10, 30, 9)), at(10, 30, 18));
  assert.equal(scheduleEnd(weekdays, at(10, 30, 18)), null);
  assert.equal(scheduleEnd(weekdays, at(10, 29, 12)), null);
  // Friday's 22:00 to 02:00 holds Friday night and the first hours of Saturday, not Saturday night.
  const nights = { days: [5], from: 22 * 60, to: 2 * 60 };
  assert.equal(scheduleEnd(nights, at(11, 4, 23)), at(11, 5, 2));
  assert.equal(scheduleEnd(nights, at(11, 5, 1)), at(11, 5, 2));
  assert.equal(scheduleEnd(nights, at(11, 5, 23)), null);
  // Equal hours: the whole day.
  assert.equal(scheduleEnd({ days: [0], from: 0, to: 0 }, at(10, 29, 23, 59)), at(10, 30, 0));

  const scheduled = { ...defaultAwake, whileScheduled: true, schedule: { days: [0], from: 13 * 60, to: 15 * 60 } };
  const state = decide(scheduled, desk);
  assert.deepEqual([state.active, state.reasons, state.until, state.scheduleUntil], [true, ["schedule"], at(10, 29, 15), at(10, 29, 15)]);
  assert.equal(decide({ ...scheduled, whileScheduled: false }, desk).active, false);
  // The later end wins; "on" has none.
  assert.equal(decide({ ...scheduled, manual: untilIn(now, 120) }, desk).until, now + 7_200_000);
  assert.equal(decide({ ...scheduled, manual: untilIn(now, 30) }, desk).until, at(10, 29, 15));
  assert.equal(decide({ ...scheduled, manual: { mode: "on" } }, desk).until, null);
  // Paired computers on older versions hear a timer.
  const sent = summary(scheduled, state, now);
  assert.deepEqual(sent.reasons, ["timer"]);
  assert.ok(isAwakeSummary(sent));
});

test("settings saved before the schedule and Coffee break existed keep everything else", () => {
  const { whileScheduled: _flag, schedule: _hours, hidden: _hidden, ...old } = { ...defaultAwake, whilePrograms: true, programs: ["obs64.exe"] };
  assert.deepEqual(awakeSettings(old), { ...defaultAwake, whilePrograms: true, programs: ["obs64.exe"] });
  // Hiding changes what shows, never what is held.
  assert.equal(awakeSettings({ ...defaultAwake, hidden: true })?.hidden, true);
  assert.equal(awakeSettings({ ...defaultAwake, hidden: "yes" }), null);
  const facts = { now: 0, running: [], onScreen: null, power: { battery: false, ac: true, percent: null } };
  assert.deepEqual(decide({ ...defaultAwake, manual: { mode: "on" }, hidden: true }, facts), decide({ ...defaultAwake, manual: { mode: "on" } }, facts));
  assert.deepEqual(awakeSettings({ ...defaultAwake, schedule: { days: [5, 1, 1], from: 0, to: 60 } })?.schedule, { days: [1, 5], from: 0, to: 60 });
  for (const schedule of [{ days: [7], from: 0, to: 60 }, { days: [1], from: 1440, to: 60 }, { days: [1], from: 0.5, to: 60 }, { days: "1", from: 0, to: 60 }, null])
    assert.equal(awakeSettings({ ...defaultAwake, schedule }), null, JSON.stringify(schedule));
});

test("back to the usual puts back only the switches of More options that were changed, and can be undone", () => {
  assert.deepEqual(awakeOptionsChanged(defaultAwake, true), []);
  const mine = { ...defaultAwake, display: false, whilePrograms: true, programs: ["obs64.exe"], onlyOnAC: true, batteryFloor: false, manual: { mode: "on" } as const, hidden: true };
  assert.deepEqual(awakeOptionsChanged(mine, true), ["display", "whilePrograms", "onlyOnAC", "batteryFloor"]);
  // Without a battery the guards do not show: they are neither counted nor touched.
  assert.deepEqual(awakeOptionsChanged(mine, false), ["display", "whilePrograms"]);
  const { apply, undo } = awakeOptionsReset(mine, true);
  assert.deepEqual(apply, { display: true, whilePrograms: false, onlyOnAC: false, batteryFloor: true });
  // The programs typed, the manual mode and Coffee break stay as they were.
  const back = { ...mine, ...apply };
  assert.deepEqual([back.programs, back.manual, back.hidden], [["obs64.exe"], { mode: "on" }, true]);
  assert.deepEqual(awakeOptionsChanged(back, true), []);
  assert.deepEqual({ ...back, ...undo }, mine);
  assert.deepEqual(awakeOptionsReset(mine, false).apply, { display: true, whilePrograms: false });
});
