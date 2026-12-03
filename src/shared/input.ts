import { panelKey } from "./edid";
import type { InputDiaryEntry } from "./inputDiary";
import type { Bounds } from "./monitor";

// DeskSwitch Input: one computer's keyboard and mouse work another paired computer. The computer being used captures
// its input and sends it over the sealed Sync session; the one receiving it plays it and owns its cursor. Three ways
// across, all optional:
// - through a screen: a monitor in this computer's layout that shows a paired computer leads to it; the cursor appears
//   there on the same physical monitor (matched by EDID), at the same place;
// - past a side: the owner places a paired computer beyond one side of this computer's screens;
// - following the screens: when no screen shows this computer any more, keyboard and mouse go where the screens are.
// Only paired computers, never by default; Ctrl+Alt+Shift+Home brings everything back.

export type Side = "left" | "right" | "top" | "bottom";
export const sides: readonly Side[] = ["left", "right", "top", "bottom"];
const opposites: Record<Side, Side> = { left: "right", right: "left", top: "bottom", bottom: "top" };
export const opposite = (side: Side): Side => opposites[side];

/** Off; this computer only takes keyboard and mouse from paired computers; or it also sends its own. */
export type InputMode = "off" | "receive" | "both";
export interface InputSettings {
  mode: InputMode;
  /** Paired computers placed beyond a side of this computer's screens, by id. */
  neighbors: Record<string, Side>;
  /** When no screen shows this computer, keyboard and mouse go to the computer the screens show. */
  follow: boolean;
}
export const defaultInput: InputSettings = { mode: "off", neighbors: {}, follow: true };

export type InputState =
  { role: "idle" } | { role: "sending"; peer: string; name: string; how: "screen" | "side" | "follow"; since: number } | { role: "receiving"; peer: string; name: string; since: number };
export interface InputView {
  settings: InputSettings;
  state: InputState;
  /** Screens of this computer that lead to a paired computer now. */
  portals: { screen: string; model: string; peer: string; name: string }[];
  /** The hooks could not be installed. */
  problem: "capture" | null;
  /** `secure`: it ended because the receiving computer went to a screen Windows keeps every program away from. */
  last: { name: string; role: "sent" | "received"; events: number; ended: number; secure?: true } | null;
  /** Other programs running here that share keyboard and mouse between computers, by name. */
  rivals: string[];
  /** The last sessions, newest first. */
  diary: InputDiaryEntry[];
}
export const emptyInputView: InputView = { settings: defaultInput, state: { role: "idle" }, portals: [], problem: null, last: null, rivals: [], diary: [] };

// Programs that also take the keyboard and mouse of one computer to another. Two of them on the same pair of
// computers intercept and replay the same events and get in each other's way, so the settings page says so.
const rivalPrograms: [RegExp, string][] = [
  [/^(powertoys\.)?mousewithoutborders(helper)?\.exe$/, "Mouse Without Borders (PowerToys)"],
  [/^synergy(s|c|-core|-server|-client)?\.exe$/, "Synergy"],
  [/^deskflow(-server|-client|-core)?\.exe$/, "Deskflow"],
  [/^barrier(s|c)?\.exe$/, "Barrier"],
  [/^input-leap(s|c)?\.exe$/, "Input Leap"],
  [/^sharemouse\.exe$/, "ShareMouse"],
];
/** The names of those programs among the running ones (executable names, whatever the case), each once. */
export function rivalsRunning(running: string[]): string[] {
  const names = running.flatMap((program) => rivalPrograms.filter(([pattern]) => pattern.test(program.toLowerCase())).map(([, name]) => name));
  return [...new Set(names)];
}

export interface Point {
  x: number;
  y: number;
}
export interface ScreenRect extends Bounds {
  id: string;
  physical?: string;
  /** The model Windows reports, to name the screen. */
  name?: string;
}
/** A screen of this computer's layout that shows a paired computer: moving onto it hands keyboard and mouse over. */
export interface Portal {
  screen: ScreenRect;
  peer: string;
}
/** How the cursor enters the receiving computer. */
export type Entry =
  /** Through the edge facing the sending computer, at this share of that edge. */
  | { kind: "side"; side: Side; ratio: number }
  /** On the same physical monitor, at the same place; through `side` when that monitor is not in its layout. */
  | { kind: "screen"; side: Side; ratio: number; physical: string; rx: number; ry: number }
  /** Following the screens: at the middle of its main screen, with no way back by an edge. */
  | { kind: "follow" };
export interface Crossing {
  peer: string;
  entry: Entry;
  /** Where this computer's cursor waits, inside a screen that shows this computer. */
  park: Point;
}

const inside = (rect: Bounds, point: Point) => point.x >= rect.x && point.x < rect.x + rect.width && point.y >= rect.y && point.y < rect.y + rect.height;
export const screenAt = <Rect extends Bounds>(screens: Rect[], point: Point) => screens.find((rect) => inside(rect, point));
const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

export function desktopBounds(screens: Bounds[]): Bounds {
  if (!screens.length) return { x: 0, y: 0, width: 0, height: 0 };
  const left = Math.min(...screens.map((rect) => rect.x)),
    top = Math.min(...screens.map((rect) => rect.y));
  const right = Math.max(...screens.map((rect) => rect.x + rect.width)),
    bottom = Math.max(...screens.map((rect) => rect.y + rect.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}
/** The nearest point the cursor can stand on: inside one of the screens. */
export function clampToDesktop(screens: Bounds[], point: Point): Point {
  let best: Point = point,
    distance = Infinity;
  for (const rect of screens) {
    const candidate = { x: clamp(point.x, rect.x, rect.x + rect.width - 1), y: clamp(point.y, rect.y, rect.y + rect.height - 1) };
    const away = Math.hypot(candidate.x - point.x, candidate.y - point.y);
    if (away < distance) [best, distance] = [candidate, away];
  }
  return best;
}
const step: Record<Side, Point> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } };
/** Share of the desktop along the edge of `side` where the point lies, 0 to 1. */
function ratioAlong(bounds: Bounds, side: Side, point: Point) {
  return side === "left" || side === "right" ? clamp((point.y - bounds.y) / Math.max(bounds.height - 1, 1), 0, 1) : clamp((point.x - bounds.x) / Math.max(bounds.width - 1, 1), 0, 1);
}
/** The side of `rect` a move from `from` came through. */
function sideEntered(rect: Bounds, from: Point): Side {
  if (from.x < rect.x) return "left";
  if (from.x >= rect.x + rect.width) return "right";
  if (from.y < rect.y) return "top";
  return "bottom";
}

/**
 * One cursor move on the computer in use, while nothing is being sent. `from` is where the cursor was, `to` where
 * Windows wants it (it may lie past the last screen when the mouse pushes against an outer edge).
 */
export function crossing(screens: ScreenRect[], portals: Portal[], neighbors: { peer: string; side: Side }[], from: Point, to: Point): Crossing | null {
  const fromPortal = portals.find((portal) => inside(portal.screen, from));
  const toPortal = portals.find((portal) => inside(portal.screen, to));
  if (toPortal && !fromPortal) {
    const { screen } = toPortal;
    const side = sideEntered(screen, from);
    const at = clampToDesktop([screen], to);
    const entry: Entry = screen.physical
      ? { kind: "screen", side, ratio: ratioAlong(screen, side, at), physical: screen.physical, rx: (at.x - screen.x) / screen.width, ry: (at.y - screen.y) / screen.height }
      : { kind: "side", side, ratio: ratioAlong(screen, side, at) };
    return { peer: toPortal.peer, entry, park: clampToDesktop(homeScreens(screens, portals), from) };
  }
  if (!neighbors.length || fromPortal) return null;
  // Pushing past an outer edge: the point beyond is on no screen.
  const at = clampToDesktop(screens, to);
  const pushed = sides.filter((side) => {
    const delta = side === "left" ? at.x - to.x : side === "right" ? to.x - at.x : side === "top" ? at.y - to.y : to.y - at.y;
    const beyond = { x: at.x + step[side].x, y: at.y + step[side].y };
    return delta > 0 && !screenAt(screens, beyond);
  });
  for (const side of pushed) {
    const neighbor = neighbors.find((item) => item.side === side);
    if (neighbor) return { peer: neighbor.peer, entry: { kind: "side", side: opposite(side), ratio: ratioAlong(desktopBounds(screens), side, at) }, park: at };
  }
  return null;
}
/** The screens that show this computer (or nobody known): the cursor may stay there. */
export function homeScreens(screens: ScreenRect[], portals: Portal[]) {
  const home = screens.filter((screen) => !portals.some((portal) => portal.screen.id === screen.id));
  return home.length ? home : screens;
}

/** Where the cursor appears on the receiving computer. */
export function entryPoint(screens: ScreenRect[], entry: Entry): Point {
  if (!screens.length) return { x: 0, y: 0 };
  if (entry.kind === "follow") {
    const main = screenAt(screens, { x: 0, y: 0 }) ?? screens[0]!;
    return { x: Math.round(main.x + main.width / 2), y: Math.round(main.y + main.height / 2) };
  }
  if (entry.kind === "screen") {
    const same = screens.find((screen) => screen.physical === entry.physical);
    if (same) return clampToDesktop([same], { x: Math.round(same.x + entry.rx * same.width), y: Math.round(same.y + entry.ry * same.height) });
  }
  const bounds = desktopBounds(screens);
  const along = (start: number, size: number) => Math.round(start + entry.ratio * (size - 1));
  const point =
    entry.side === "left"
      ? { x: bounds.x, y: along(bounds.y, bounds.height) }
      : entry.side === "right"
        ? { x: bounds.x + bounds.width - 1, y: along(bounds.y, bounds.height) }
        : entry.side === "top"
          ? { x: along(bounds.x, bounds.width), y: bounds.y }
          : { x: along(bounds.x, bounds.width), y: bounds.y + bounds.height - 1 };
  return clampToDesktop(screens, point);
}

/** The edge the receiving computer gives the cursor back through, if any. */
export const backSide = (entry: Entry): Side | null => (entry.kind === "follow" ? null : entry.side);

/**
 * A move on the receiving computer: where its cursor goes, or that it went back past the edge it came through.
 * - `entered` is the screen the cursor came in on, when both computers see that monitor. Leaving it past the edge it was
 *   entered by gives the cursor back at once, whatever this computer has beyond that edge: on the desk, the sending
 *   computer has a screen of its own there (the cursor came from it). `screen` says the ratio is along that screen.
 * - Otherwise going back takes a move toward that edge from a screen with no other screen beyond it in that direction.
 */
export function remoteMove(screens: ScreenRect[], from: Point, dx: number, dy: number, back: Side | null, entered: Bounds | null = null): { to: Point } | { leave: { ratio: number; screen?: true } } {
  const wanted = { x: from.x + dx, y: from.y + dy };
  if (back && entered && inside(entered, from)) {
    const past = back === "left" ? wanted.x < entered.x : back === "right" ? wanted.x >= entered.x + entered.width : back === "top" ? wanted.y < entered.y : wanted.y >= entered.y + entered.height;
    if (past) return { leave: { ratio: ratioAlong(entered, back, clampToDesktop([entered], wanted)), screen: true } };
  }
  if (screenAt(screens, wanted)) return { to: wanted };
  if (back) {
    const horizontal = back === "left" || back === "right";
    const toward = back === "left" ? dx < 0 : back === "right" ? dx > 0 : back === "top" ? dy < 0 : dy > 0;
    const along = horizontal ? { x: from.x + dx, y: from.y } : { x: from.x, y: from.y + dy };
    const here = screenAt(screens, from);
    if (toward && here && !screenAt(screens, along) && !screenBeyond(screens, here, from, back)) return { leave: { ratio: ratioAlong(desktopBounds(screens), back, clampToDesktop([here], along)) } };
  }
  return { to: clampToDesktop(screens, wanted) };
}
/** Another screen lies past this screen's edge on that side, in the cursor's row or column. */
function screenBeyond(screens: Bounds[], here: Bounds, point: Point, side: Side) {
  return screens.some((rect) => {
    if (rect === here) return false;
    if (side === "left") return rect.x + rect.width <= here.x && point.y >= rect.y && point.y < rect.y + rect.height;
    if (side === "right") return rect.x >= here.x + here.width && point.y >= rect.y && point.y < rect.y + rect.height;
    if (side === "top") return rect.y + rect.height <= here.y && point.x >= rect.x && point.x < rect.x + rect.width;
    return rect.y >= here.y + here.height && point.x >= rect.x && point.x < rect.x + rect.width;
  });
}
/** How far inside this computer's screen the cursor comes back, so a hand that shakes does not cross again at once. */
const returnInset = 6;
/** Where this computer's cursor comes back when the other one gives it back through its edge. `viaScreen` says it
 * left the shared monitor itself past the edge it went in by: the cursor comes back beside that edge, at that height. */
export function returnPoint(screens: ScreenRect[], portals: Portal[], crossed: Crossing, ratio: number, viaScreen = false): Point {
  if (crossed.entry.kind === "screen" && viaScreen) {
    const { physical, side } = crossed.entry;
    const shared = screens.find((screen) => screen.physical === physical);
    if (!shared) return crossed.park;
    const across = (start: number, size: number) => Math.round(start + ratio * (size - 1));
    const point =
      side === "left"
        ? { x: shared.x - returnInset, y: across(shared.y, shared.height) }
        : side === "right"
          ? { x: shared.x + shared.width - 1 + returnInset, y: across(shared.y, shared.height) }
          : side === "top"
            ? { x: across(shared.x, shared.width), y: shared.y - returnInset }
            : { x: across(shared.x, shared.width), y: shared.y + shared.height - 1 + returnInset };
    return clampToDesktop(homeScreens(screens, portals), point);
  }
  if (crossed.entry.kind !== "side") return crossed.park;
  const home = homeScreens(screens, portals);
  const side = opposite(crossed.entry.side);
  const bounds = desktopBounds(home);
  const along = (start: number, size: number) => Math.round(start + ratio * (size - 1));
  const point =
    side === "left"
      ? { x: bounds.x, y: along(bounds.y, bounds.height) }
      : side === "right"
        ? { x: bounds.x + bounds.width - 1, y: along(bounds.y, bounds.height) }
        : side === "top"
          ? { x: along(bounds.x, bounds.width), y: bounds.y }
          : { x: along(bounds.x, bounds.width), y: bounds.y + bounds.height - 1 };
  return clampToDesktop(home, point);
}

/**
 * The paired computer the screens show when none shows this one (the most screens win; a tie is no answer). Each entry
 * is the computer named on a screen's confirmed input: null when that input has no name (it could be this computer, so
 * nothing follows), undefined when the screen has no confirmed input (left out).
 */
export function followTarget(shown: (string | null | undefined)[], me: string, peers: { id: string; name: string; online: boolean; accepts: boolean }[]): string | null {
  if (shown.includes(null)) return null;
  const names = shown.filter((name): name is string => !!name).map((name) => name.toLocaleLowerCase());
  if (!names.length || names.includes(me.toLocaleLowerCase())) return null;
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  if (ranked.length > 1 && ranked[0]![1] === ranked[1]![1]) return null;
  const peer = peers.find((item) => item.name.toLocaleLowerCase() === ranked[0]![0] && item.online && item.accepts);
  return peer?.id ?? null;
}

/** Why no screen leads to a paired computer now: no input carries its name; one does, but the monitor shows another
 * input (or was not read yet); or the monitor with that input is not on the Windows desktop any more. */
export type WayIssue = "unnamed" | "elsewhere" | "gone";
export interface PeerWay {
  /** A screen of this computer shows it now. */
  screen: boolean;
  side: Side | null;
  /** Set only when neither a screen nor a side leads there. */
  issue: WayIssue | null;
}
/** How the cursor can reach a paired computer now, for the settings page. `named` lists every input that carries a
 * computer's name, with whether its monitor is on this computer's desktop now. */
export function peerWay(peer: { id: string; name: string }, portals: { peer: string }[], neighbors: Record<string, Side>, named: { computer: string; listed: boolean }[]): PeerWay {
  const screen = portals.some((portal) => portal.peer === peer.id);
  const side = neighbors[peer.id] ?? null;
  const mine = named.filter((item) => item.computer.toLocaleLowerCase() === peer.name.toLocaleLowerCase());
  const issue: WayIssue | null = screen || side ? null : !mine.length ? "unnamed" : mine.some((item) => item.listed) ? "elsewhere" : "gone";
  return { screen, side, issue };
}

// Messages over the Sync session. Moves are deltas the sending computer measured (already accelerated by Windows).
// `secure` on a refusal or on a leave: the receiving computer is on one of Windows' protected screens (the password
// prompt, Ctrl+Alt+Del, an administrator prompt), where nothing sent arrives, so it takes nothing for now.
export type MouseButton = "left" | "right" | "middle" | "x1" | "x2";
export interface KeyStroke {
  vk: number;
  scan: number;
  extended: boolean;
}
export type InputMessage =
  | { t: "input-enter"; sid: string; entry: Entry }
  | { t: "input-entered"; sid: string; ok: boolean; secure?: true }
  | { t: "input-move"; sid: string; dx: number; dy: number }
  | { t: "input-button"; sid: string; button: MouseButton; down: boolean }
  | { t: "input-wheel"; sid: string; delta: number; horizontal: boolean }
  | { t: "input-key"; sid: string; key: KeyStroke; down: boolean }
  | { t: "input-leave"; sid: string; ratio: number; screen?: true; secure?: true }
  | { t: "input-release"; sid: string }
  /** A sign of life within a session (from 0.38.0): sent every second by the computer in use and answered by the other. */
  | { t: "input-beat"; sid: string };

const sid = (value: unknown) => typeof value === "string" && /^[\w-]{1,40}$/.test(value);
const finite = (value: unknown, limit: number): value is number => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit;
const share = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
const isSide = (value: unknown): value is Side => (sides as readonly unknown[]).includes(value);
function entry(value: unknown): Entry | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (item.kind === "follow") return { kind: "follow" };
  if (!isSide(item.side) || !share(item.ratio)) return null;
  if (item.kind === "side") return { kind: "side", side: item.side, ratio: item.ratio };
  if (item.kind === "screen" && typeof item.physical === "string" && item.physical.length > 0 && item.physical.length <= 96 && share(item.rx) && share(item.ry))
    return { kind: "screen", side: item.side, ratio: item.ratio, physical: panelKey(item.physical), rx: item.rx, ry: item.ry };
  return null;
}
/** A message from a paired computer, kept only when every field is in shape. */
export function inputMessage(value: unknown): InputMessage | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (!sid(item.sid)) return null;
  const id = item.sid as string;
  switch (item.t) {
    case "input-enter": {
      const parsed = entry(item.entry);
      return parsed ? { t: "input-enter", sid: id, entry: parsed } : null;
    }
    case "input-entered":
      return typeof item.ok === "boolean" ? { t: "input-entered", sid: id, ok: item.ok, ...(!item.ok && item.secure === true ? { secure: true as const } : {}) } : null;
    case "input-move":
      return finite(item.dx, 20_000) && finite(item.dy, 20_000) ? { t: "input-move", sid: id, dx: Math.round(item.dx), dy: Math.round(item.dy) } : null;
    case "input-button":
      return ["left", "right", "middle", "x1", "x2"].includes(item.button as string) && typeof item.down === "boolean"
        ? { t: "input-button", sid: id, button: item.button as MouseButton, down: item.down }
        : null;
    case "input-wheel":
      return finite(item.delta, 12_000) && typeof item.horizontal === "boolean" ? { t: "input-wheel", sid: id, delta: Math.round(item.delta), horizontal: item.horizontal } : null;
    case "input-key": {
      const key = item.key as Record<string, unknown> | undefined;
      const ok =
        !!key &&
        Number.isInteger(key.vk) &&
        (key.vk as number) >= 1 &&
        (key.vk as number) <= 254 &&
        Number.isInteger(key.scan) &&
        (key.scan as number) >= 0 &&
        (key.scan as number) <= 0x1ff &&
        typeof key.extended === "boolean" &&
        typeof item.down === "boolean";
      return ok ? { t: "input-key", sid: id, key: { vk: key!.vk as number, scan: key!.scan as number, extended: key!.extended as boolean }, down: item.down as boolean } : null;
    }
    case "input-leave":
      return share(item.ratio)
        ? { t: "input-leave", sid: id, ratio: item.ratio, ...(item.screen === true ? { screen: true as const } : {}), ...(item.secure === true ? { secure: true as const } : {}) }
        : null;
    case "input-release":
      return { t: "input-release", sid: id };
    case "input-beat":
      return { t: "input-beat", sid: id };
    default:
      return null;
  }
}

/** Keys and buttons held down on the receiving computer, so a session that ends never leaves one stuck. */
export class HeldInput {
  private readonly keys = new Map<number, KeyStroke>();
  private readonly buttons = new Set<MouseButton>();
  key(key: KeyStroke, down: boolean) {
    if (down) this.keys.set(key.vk, key);
    else this.keys.delete(key.vk);
  }
  button(button: MouseButton, down: boolean) {
    if (down) this.buttons.add(button);
    else this.buttons.delete(button);
  }
  /** Everything still down, emptied. */
  drain(): { keys: KeyStroke[]; buttons: MouseButton[] } {
    const held = { keys: [...this.keys.values()], buttons: [...this.buttons] };
    this.keys.clear();
    this.buttons.clear();
    return held;
  }
  get size() {
    return this.keys.size + this.buttons.size;
  }
  get buttonCount() {
    return this.buttons.size;
  }
  holdsKey(vk: number) {
    return this.keys.has(vk);
  }
  holdsButton(button: MouseButton) {
    return this.buttons.has(button);
  }
}
export type OwnPress = { kind: "key"; key: KeyStroke; down: boolean } | { kind: "button"; button: MouseButton; down: boolean };
/**
 * A key or button event on the computer in use, weighed against what went down while it still had its keyboard and
 * mouse (`held`). The release of one of those must reach Windows even after sending started, or Windows keeps it
 * pressed ("release", and it is forgotten); its auto-repeat is not for the other computer ("repeat"). Null for the rest.
 */
export function heldBefore(held: HeldInput, event: OwnPress): "release" | "repeat" | null {
  if (!(event.kind === "key" ? held.holdsKey(event.key.vk) : held.holdsButton(event.button))) return null;
  if (event.down) return "repeat";
  if (event.kind === "key") held.key(event.key, false);
  else held.button(event.button, false);
  return "release";
}

// The way back home: the owner's "bring the screens" combination, recognized among the keys being sent.
const modifierKeys: Record<string, number[]> = { Ctrl: [0x11, 0xa2, 0xa3], Alt: [0x12, 0xa4, 0xa5], Shift: [0x10, 0xa0, 0xa1], Super: [0x5b, 0x5c] };
const namedVk: Record<string, number> = {
  Space: 0x20,
  PageUp: 0x21,
  PageDown: 0x22,
  End: 0x23,
  Home: 0x24,
  Left: 0x25,
  Up: 0x26,
  Right: 0x27,
  Down: 0x28,
  Insert: 0x2d,
  Delete: 0x2e,
  Tab: 0x09,
  Backspace: 0x08,
};
/** The virtual key and modifiers of an accelerator ("Ctrl+Alt+Shift+Home"), or null when it has no key here. */
export function acceleratorKeys(accelerator: string | null): { vk: number; modifiers: string[] } | null {
  if (!accelerator) return null;
  const parts = accelerator.split("+");
  const key = parts.pop()!;
  const vk = /^[A-Z0-9]$/.test(key) ? key.charCodeAt(0) : /^F(\d{1,2})$/.test(key) ? 0x6f + Number(key.slice(1)) : /^num(\d)$/.test(key) ? 0x60 + Number(key.slice(3)) : namedVk[key];
  return vk ? { vk, modifiers: parts } : null;
}
export function matchesAccelerator(combo: { vk: number; modifiers: string[] } | null, vk: number, held: Set<number>) {
  if (!combo || combo.vk !== vk) return false;
  return Object.entries(modifierKeys).every(([name, codes]) => combo.modifiers.includes(name) === codes.some((code) => held.has(code)));
}

const neighborsOk = (value: unknown): value is Record<string, Side> =>
  !!value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length <= 16 && Object.entries(value).every(([id, side]) => id.length > 0 && id.length <= 64 && isSide(side));
/** Settings as stored or sent by the page, every field in shape. */
export function inputSettings(value: unknown): InputSettings | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (item.mode !== "off" && item.mode !== "receive" && item.mode !== "both") return null;
  if (!neighborsOk(item.neighbors) || typeof item.follow !== "boolean") return null;
  return { mode: item.mode, neighbors: { ...item.neighbors }, follow: item.follow };
}
