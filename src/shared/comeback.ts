import type { SwitchStatus } from "./inputSwitch";

// Coming back to this computer. Some monitors pick another input by themselves when this computer's picture goes
// away (screens off while idle, sleep): coming back, the owner finds a screen on the notebook. DeskSwitch notes each
// monitor's input when the owner leaves, looks again when someone touches this computer after a long enough absence,
// and either says what changed or brings those monitors back. A switch someone asked for is never undone.

export type ComebackMode = "off" | "notify" | "restore";
export const comebackModes: readonly ComebackMode[] = ["off", "notify", "restore"];
/** Saying what changed sends nothing to the monitors: it is the default. */
export const defaultComeback: ComebackMode = "notify";

/** A monitor as the owner left it. */
export interface LeftScreen {
  id: string;
  name: string;
  physical?: string;
  input: number;
}
/** A monitor found elsewhere on coming back, or one brought back on request, and how its switch went. */
export interface ComebackChange {
  id: string;
  name: string;
  from: number;
  to: number | null;
  status?: SwitchStatus;
}
export interface ComebackView {
  mode: ComebackMode;
  /** "found": waiting for the owner; "restoring": switching back; "done": each change has its status. */
  stage: "idle" | "found" | "restoring" | "done";
  changes: ComebackChange[];
  at: number | null;
  /** The owner asked (shortcut, tray, button): bring every screen to this computer, not only what changed. */
  requested?: true;
}
export const idleComeback = (mode: ComebackMode): ComebackView => ({ mode, stage: "idle", changes: [], at: null });

/** Away once nothing touched this computer for a minute: the monitors' inputs are noted then, before screens go off. */
export const leftAfterSeconds = 60;
/** Coming back counts after two minutes away at least, so a pause to read never sets off a check. */
export const awayAtLeastSeconds = 120;
/** Someone touched the computer again. */
export const backBelowSeconds = 10;

export interface Presence {
  away: boolean;
  /** The longest the computer went untouched since the owner left. */
  longest: number;
  /** It was locked or went to sleep: coming back always counts. */
  forced: boolean;
}
export const present: Presence = { away: false, longest: 0, forced: false };

/** One look at how long nothing has touched this computer. */
export function presenceStep(state: Presence, idleSeconds: number): { state: Presence; event: "left" | "back" | null } {
  if (!state.away) return idleSeconds >= leftAfterSeconds ? { state: { away: true, longest: idleSeconds, forced: false }, event: "left" } : { state, event: null };
  if (idleSeconds < backBelowSeconds) return { state: present, event: state.forced || state.longest >= awayAtLeastSeconds ? "back" : null };
  return { state: { ...state, longest: Math.max(state.longest, idleSeconds) }, event: null };
}
/** Locked or asleep: away at once, and coming back will count. */
export function presenceAway(state: Presence): { state: Presence; event: "left" | null } {
  return { state: { away: true, longest: state.longest, forced: true }, event: state.away ? null : "left" };
}

/** Monitors that show another input now than when the owner left, except those someone asked to switch. A monitor
 * that did not answer is left out: unknown is not a change. */
export function comebackChanges(left: LeftScreen[], current: ReadonlyMap<string, number | null>, asked: (screen: LeftScreen) => boolean): ComebackChange[] {
  return left.flatMap((screen) => {
    const now = current.get(screen.id);
    if (now === undefined || now === null || now === screen.input || asked(screen)) return [];
    return [{ id: screen.id, name: screen.name, from: screen.input, to: now }];
  });
}

/** Where each monitor goes to show this computer: the input named after it, or else the one it showed when the owner
 * left. Monitors with neither stay out. */
export function homeInputs(targets: { id: string; name: string }[], named: (id: string) => number | null, left: LeftScreen[]): { id: string; name: string; input: number }[] {
  return targets.flatMap((target) => {
    const input = named(target.id) ?? left.find((screen) => screen.id === target.id && screen.name === target.name)?.input ?? null;
    return input === null ? [] : [{ id: target.id, name: target.name, input }];
  });
}

export function isComebackMode(value: unknown): value is ComebackMode {
  return (comebackModes as readonly unknown[]).includes(value);
}
