// DeskSwitch Awake: keep this computer from sleeping, by hand (for a while, until a time, or until turned off) or by
// itself while a chosen program runs, while a monitor shows this computer or during set hours of the week. Guards can
// hold it back on battery. Each computer decides for itself; a paired computer can only set the manual mode.

export type AwakeManual = { mode: "off" } | { mode: "on" } | { mode: "until"; until: number };
/** Set hours on chosen days of the week, in local time. */
export interface AwakeSchedule {
  /** The days a window starts on, 0 for Sunday. */
  days: number[];
  /** Minutes after midnight. A window that ends at or before its start runs past midnight; equal means all day. */
  from: number;
  to: number;
}
export interface AwakeSettings {
  manual: AwakeManual;
  /** Keep the screen on too, not only the computer. */
  display: boolean;
  whilePrograms: boolean;
  /** Executable names, lower case (obs64.exe). */
  programs: string[];
  whileOnScreen: boolean;
  /** The name this computer has in the input associations of the monitors. */
  screenComputer: string | null;
  onlyOnAC: boolean;
  batteryFloor: boolean;
  whileScheduled: boolean;
  schedule: AwakeSchedule;
  /** Coffee break ("Hora do Café"): nothing of Keep awake shows on this computer, in the window, the quick panel or
   * the tray. What is set keeps working; only the shortcut shows it again. */
  hidden: boolean;
}
export interface PowerFacts {
  battery: boolean;
  ac: boolean;
  percent: number | null;
}
export interface AwakeFacts {
  now: number;
  running: string[];
  /** A monitor shows this computer now; null when unknown (no name chosen, or no confirmed input). */
  onScreen: boolean | null;
  power: PowerFacts;
}
export type AwakeReason = "manual" | "timer" | "program" | "screen" | "schedule";
export type AwakeBlock = "battery" | "unplugged";
export interface AwakeState {
  /** The power request is held. */
  active: boolean;
  reasons: AwakeReason[];
  until: number | null;
  blocked: AwakeBlock | null;
  display: boolean;
  /** The first chosen program found running. */
  program: string | null;
  onScreen: boolean | null;
  /** The end of the scheduled window under way, when the schedule is on and it is that time. */
  scheduleUntil: number | null;
}
/** What a paired computer learns about this one. A scheduled window goes as a timer: versions before 0.21.0 refuse
 * reasons they do not know, and both end at a known time. */
export interface AwakeSummary {
  active: boolean;
  manual: AwakeManual["mode"];
  until: number | null;
  reasons: Exclude<AwakeReason, "schedule">[];
  blocked: AwakeBlock | null;
}
export interface AwakeView {
  settings: AwakeSettings;
  state: AwakeState;
  power: PowerFacts;
  /** Computer names from the input associations, for "while on screen". */
  computers: string[];
}

export const batteryFloorPercent = 20;
export const awakeDurations = [30, 60, 120, 240] as const;
export const defaultAwake: AwakeSettings = {
  manual: { mode: "off" },
  display: true,
  whilePrograms: false,
  programs: [],
  whileOnScreen: false,
  screenComputer: null,
  onlyOnAC: false,
  batteryFloor: true,
  whileScheduled: false,
  schedule: { days: [1, 2, 3, 4, 5], from: 9 * 60, to: 18 * 60 },
  hidden: false,
};
/** The options of Keep awake that wait in More options: the switches, not the lists and hours typed under them. */
export const awakeOptions = ["display", "whilePrograms", "whileOnScreen", "whileScheduled", "onlyOnAC", "batteryFloor"] as const;
export type AwakeOption = (typeof awakeOptions)[number];
export type AwakeOptionPatch = Partial<Pick<AwakeSettings, AwakeOption>>;
/** The ones that are not as they come. Without a battery the guards do not show, so they do not count. */
export function awakeOptionsChanged(settings: AwakeSettings, battery: boolean): AwakeOption[] {
  return awakeOptions.filter((key) => settings[key] !== defaultAwake[key] && (battery || (key !== "onlyOnAC" && key !== "batteryFloor")));
}
/** What puts them back as they come, and what undoes that. The programs, the days and the hours stay as typed. */
export function awakeOptionsReset(settings: AwakeSettings, battery: boolean): { apply: AwakeOptionPatch; undo: AwakeOptionPatch } {
  const changed = awakeOptionsChanged(settings, battery);
  return { apply: Object.fromEntries(changed.map((key) => [key, defaultAwake[key]])), undo: Object.fromEntries(changed.map((key) => [key, settings[key]])) };
}
export const emptyAwakeView: AwakeView = {
  settings: defaultAwake,
  state: { active: false, reasons: [], until: null, blocked: null, display: true, program: null, onScreen: null, scheduleUntil: null },
  power: { battery: false, ac: true, percent: null },
  computers: [],
};

export function untilIn(now: number, minutes: number): AwakeManual {
  return { mode: "until", until: now + minutes * 60_000 };
}
/** The next time the clock shows hh:mm, today or tomorrow. */
export function untilClock(now: number, hours: number, minutes: number): AwakeManual {
  const at = new Date(now);
  at.setHours(hours, minutes, 0, 0);
  if (at.getTime() <= now) at.setDate(at.getDate() + 1);
  return { mode: "until", until: at.getTime() };
}
/** A timed session that has run out is off. */
export function liveManual(manual: AwakeManual, now: number): AwakeManual {
  return manual.mode === "until" && manual.until <= now ? { mode: "off" } : manual;
}

/** The end of the scheduled window this moment falls in, or null outside every window. Today's window, or yesterday's
 * when it runs past midnight; local dates, so a change of clock time keeps the hours as written. */
export function scheduleEnd(schedule: AwakeSchedule, now: number): number | null {
  const length = (schedule.to - schedule.from + 1440) % 1440 || 1440;
  for (const offset of [0, -1]) {
    const start = new Date(now);
    start.setDate(start.getDate() + offset);
    if (!schedule.days.includes(start.getDay())) continue;
    start.setHours(0, schedule.from, 0, 0);
    const end = new Date(start);
    end.setMinutes(end.getMinutes() + length);
    if (start.getTime() <= now && now < end.getTime()) return end.getTime();
  }
  return null;
}

export function decide(settings: AwakeSettings, facts: AwakeFacts): AwakeState {
  const manual = liveManual(settings.manual, facts.now);
  const program = settings.whilePrograms ? (settings.programs.find((name) => facts.running.includes(name)) ?? null) : null;
  const onScreen = settings.whileOnScreen ? facts.onScreen : null;
  const scheduleUntil = settings.whileScheduled ? scheduleEnd(settings.schedule, facts.now) : null;
  const reasons: AwakeReason[] = [];
  if (manual.mode === "on") reasons.push("manual");
  if (manual.mode === "until") reasons.push("timer");
  if (program) reasons.push("program");
  if (onScreen) reasons.push("screen");
  if (scheduleUntil !== null) reasons.push("schedule");
  // The time it ends, when what holds it has an end: the later of a timer and the scheduled window.
  const ends = [manual.mode === "until" ? manual.until : null, scheduleUntil].filter((at): at is number => at !== null);
  const until = manual.mode === "on" || !ends.length ? null : Math.max(...ends);
  const { power } = facts;
  const blocked: AwakeBlock | null =
    power.battery && !power.ac && settings.onlyOnAC
      ? "unplugged"
      : power.battery && !power.ac && settings.batteryFloor && power.percent !== null && power.percent < batteryFloorPercent
        ? "battery"
        : null;
  return {
    active: reasons.length > 0 && !blocked,
    reasons,
    until,
    blocked: reasons.length ? blocked : null,
    display: settings.display,
    program,
    onScreen,
    scheduleUntil,
  };
}
export function summary(settings: AwakeSettings, state: AwakeState, now: number): AwakeSummary {
  const reasons = [...new Set(state.reasons.map((reason) => (reason === "schedule" ? "timer" : reason)))];
  return { active: state.active, manual: liveManual(settings.manual, now).mode, until: state.until, reasons, blocked: state.blocked };
}

const programName = (value: unknown): value is string => typeof value === "string" && /^[^\\/:*?"<>|]{1,64}\.exe$/i.test(value);
export function isAwakeManual(value: unknown): value is AwakeManual {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (item.mode === "off" || item.mode === "on") return Object.keys(item).length === 1;
  return item.mode === "until" && typeof item.until === "number" && Number.isFinite(item.until) && item.until > 0 && Object.keys(item).length === 2;
}
function awakeSchedule(value: unknown): AwakeSchedule | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  const minute = (field: unknown) => typeof field === "number" && Number.isInteger(field) && field >= 0 && field < 1440;
  if (!Array.isArray(item.days) || item.days.length > 7 || !item.days.every((day) => typeof day === "number" && Number.isInteger(day) && day >= 0 && day <= 6)) return null;
  if (!minute(item.from) || !minute(item.to)) return null;
  return { days: [...new Set(item.days as number[])].sort((a, b) => a - b), from: item.from as number, to: item.to as number };
}
/** Settings as stored or sent by the page: every field in shape, programs normalized to lower case. A file from before
 * the schedule existed gets it off, with the default hours; one from before Coffee break is not hidden. */
export function awakeSettings(value: unknown): AwakeSettings | null {
  if (!value || typeof value !== "object") return null;
  const item: Record<string, unknown> = { whileScheduled: defaultAwake.whileScheduled, schedule: defaultAwake.schedule, hidden: defaultAwake.hidden, ...(value as Record<string, unknown>) };
  const flags = ["display", "whilePrograms", "whileOnScreen", "onlyOnAC", "batteryFloor", "whileScheduled", "hidden"] as const;
  if (!isAwakeManual(item.manual) || flags.some((flag) => typeof item[flag] !== "boolean")) return null;
  if (!Array.isArray(item.programs) || item.programs.length > 16 || !item.programs.every(programName)) return null;
  if (item.screenComputer !== null && (typeof item.screenComputer !== "string" || !item.screenComputer.trim() || item.screenComputer.length > 64)) return null;
  const schedule = awakeSchedule(item.schedule);
  if (!schedule) return null;
  return {
    manual: item.manual,
    display: item.display as boolean,
    whilePrograms: item.whilePrograms as boolean,
    programs: [...new Set((item.programs as string[]).map((name) => name.toLowerCase()))],
    whileOnScreen: item.whileOnScreen as boolean,
    screenComputer: item.screenComputer as string | null,
    onlyOnAC: item.onlyOnAC as boolean,
    batteryFloor: item.batteryFloor as boolean,
    whileScheduled: item.whileScheduled as boolean,
    schedule,
    hidden: item.hidden as boolean,
  };
}
export function isAwakeSummary(value: unknown): value is AwakeSummary {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  const reasons = ["manual", "timer", "program", "screen"];
  return (
    typeof item.active === "boolean" &&
    (item.manual === "off" || item.manual === "on" || item.manual === "until") &&
    (item.until === null || (typeof item.until === "number" && Number.isFinite(item.until))) &&
    Array.isArray(item.reasons) &&
    item.reasons.length <= 4 &&
    item.reasons.every((reason) => reasons.includes(reason as string)) &&
    (item.blocked === null || item.blocked === "battery" || item.blocked === "unplugged")
  );
}
