import { panelKey } from "./edid";
import { isProfile, thisComputer, type Assignment, type AssignmentLevels, type InputProfile, type ProfileAwake, type ProfileSchedule } from "./profiles";
import { normalizeShortcut } from "./shortcuts";

// Profiles copied from a paired computer. A monitor travels by its physical key (the one Sync matches screens by),
// never by its Windows path, which differs on each computer. What this computer cannot reach stays out, and so do the
// shortcut and the hours, which would fire on both. The copy is independent of its source from then on.

/** One monitor of a profile as the computer that owns the profile describes it. */
export interface SharedTarget {
  /** Null when that computer cannot tell which monitor it is right now (unplugged there, or a screen without an EDID key). */
  physical: string | null;
  /** The monitor's name there, for the line that says it stays out. */
  name: string;
  input?: number;
  levels?: AssignmentLevels;
}
export interface SharedProfile {
  id: string;
  name: string;
  targets: SharedTarget[];
  /** As saved there: "this" is the computer that sent it. */
  awake?: ProfileAwake[];
  /** Sent only so the list can say they stay behind. */
  shortcut?: string;
  schedule?: ProfileSchedule;
}
/** A profile of a paired computer as it would be saved here. */
export interface ImportCandidate {
  id: string;
  name: string;
  /** Its own name, or the copy's name when a profile here already has it. */
  saveAs: string;
  targets: Assignment[];
  /** Monitors of the profile that stay out, by the name they have there; unseen when that computer could not identify them. */
  left: { name: string; unseen?: true }[];
  awake?: ProfileAwake[];
  shortcut?: string;
  schedule?: ProfileSchedule;
  /** same: a profile here already does exactly this. empty: none of its monitors is reached from here. */
  status: "ready" | "same" | "empty";
  /** The profile here that already does the same. */
  existing?: string;
}
export interface ProfileOffer {
  peer: { id: string; name: string };
  /** old: that computer's DeskSwitch is from before profiles could be copied. */
  state: "ready" | "offline" | "old" | "noAnswer";
  profiles: ImportCandidate[];
}
export interface ImportPick {
  peer: string;
  id: string;
  /** The name the owner gave the copy, in place of the profile's own. */
  name?: string;
}
export interface ImportResult {
  peer: string;
  name: string;
  saveAs: string;
  /** Monitors the copy changes, out of the ones the profile has there. */
  kept: number;
  total: number;
  left: ImportCandidate["left"];
  status: "imported" | "same" | "failed";
  existing?: string;
}
export interface ImportContext {
  /** Monitors listed here. */
  screens: { path: string; name: string; physical?: string }[];
  /** Profiles saved here. */
  profiles: InputProfile[];
  peer: { id: string; name: string };
  /** This computer's id among paired computers. */
  me: string;
  /** "{name} (de {peer})" in the language of the interface. */
  copyName: string;
}

const maxName = 64;
/** A name typed for a copy: trimmed, or null when it is empty, too long or carries control characters. */
export function importableName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return name && name.length <= maxName && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(name) ? name : null;
}
/** The most a list may weigh on the wire, well under the session's frame limit. */
export const sharedLimit = 300_000;

export function shareProfile(profile: InputProfile, describe: (target: Assignment) => { physical: string | null; name: string }): SharedProfile {
  return {
    id: profile.id,
    name: profile.name,
    targets: profile.targets.map((target) => ({ ...describe(target), ...(target.input !== undefined ? { input: target.input } : {}), ...(target.levels ? { levels: target.levels } : {}) })),
    ...(profile.awake ? { awake: profile.awake } : {}),
    ...(profile.shortcut ? { shortcut: profile.shortcut } : {}),
    ...(profile.schedule ? { schedule: profile.schedule } : {}),
  };
}
/** The first profiles that fit in one message. */
export function fitShared(list: SharedProfile[], limit = sharedLimit): SharedProfile[] {
  const kept: SharedProfile[] = [];
  let size = 2;
  for (const item of list) {
    size += JSON.stringify(item).length + 1;
    if (size > limit) break;
    kept.push(item);
  }
  return kept;
}

/** What a paired computer sent, kept only if every profile passes the checks a saved one passes. */
export function sharedProfiles(value: unknown): SharedProfile[] | null {
  if (!Array.isArray(value) || value.length > 128) return null;
  const list: SharedProfile[] = [];
  const ids = new Set<string>();
  for (const raw of value as Record<string, unknown>[]) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.targets) || raw.targets.length > 128) return null;
    const targets: SharedTarget[] = [];
    for (const item of raw.targets as Record<string, unknown>[]) {
      if (!item || typeof item !== "object" || typeof item.name !== "string" || item.name.length > 128) return null;
      if (item.physical !== null && (typeof item.physical !== "string" || !item.physical || item.physical.length > 96)) return null;
      targets.push({
        physical: item.physical === null ? null : panelKey(item.physical as string),
        name: item.name,
        ...(item.input !== undefined ? { input: item.input as number } : {}),
        ...(item.levels !== undefined ? { levels: item.levels as AssignmentLevels } : {}),
      });
    }
    // A stand-in path per monitor: the rest is checked exactly as a profile saved here.
    const shaped = {
      id: raw.id,
      name: raw.name,
      targets: targets.map(({ name, input, levels }, index) => ({ path: `shared:${index}`, name, ...(input !== undefined ? { input } : {}), ...(levels !== undefined ? { levels } : {}) })),
      ...(raw.awake !== undefined ? { awake: raw.awake } : {}),
      ...(raw.schedule !== undefined ? { schedule: raw.schedule } : {}),
    };
    if (!isProfile(shaped) || ids.has(shaped.id)) return null;
    ids.add(shaped.id);
    const shortcut = normalizeShortcut(raw.shortcut);
    list.push({
      id: shaped.id,
      name: shaped.name,
      targets,
      ...(shaped.awake ? { awake: shaped.awake } : {}),
      ...(shortcut ? { shortcut } : {}),
      ...(shaped.schedule ? { schedule: shaped.schedule } : {}),
    });
  }
  return list;
}

const lower = (value: string) => value.toLocaleLowerCase();
/** What a profile does, whatever it is called: its monitors with their input and levels, and its Keep awake. */
function effect(profile: Pick<InputProfile, "targets" | "awake">) {
  const targets = profile.targets
    .map((target) => [lower(target.path), target.name, target.input ?? null, Object.entries(target.levels ?? {}).sort(([a], [b]) => a.localeCompare(b))] as const)
    .sort((a, b) => a[0].localeCompare(b[0]));
  const awake = (profile.awake ?? []).map((item) => [item.computer, item.mode] as const).sort((a, b) => a[0].localeCompare(b[0]));
  return JSON.stringify([targets, awake]);
}

/** The name a copy gets when one here already has its name: "Work (from Notebook)", then "… 2", within the name limit. */
export function importName(name: string, taken: string[], peer: string, copyName: string): string {
  const used = new Set(taken.map(lower));
  if (!used.has(lower(name))) return name;
  const from = peer.length > 24 ? `${peer.slice(0, 23).trimEnd()}…` : peer;
  for (let count = 1; count < 100; count++) {
    const tail = copyName.replace("{name}", "").replace("{peer}", from) + (count > 1 ? ` ${count}` : "");
    const next = `${name.slice(0, Math.max(1, maxName - tail.length)).trimEnd()}${tail}`;
    if (!used.has(lower(next))) return next;
  }
  return name;
}

export function importCandidate(shared: SharedProfile, context: ImportContext): ImportCandidate {
  const targets: Assignment[] = [];
  const left: ImportCandidate["left"] = [];
  for (const item of shared.targets) {
    const screen = item.physical === null ? undefined : context.screens.find((candidate) => candidate.physical === item.physical && candidate.name);
    if (!screen) left.push({ name: item.name, ...(item.physical === null ? { unseen: true as const } : {}) });
    else if (!targets.some((target) => target.path === screen.path))
      targets.push({ path: screen.path, name: screen.name, ...(item.input !== undefined ? { input: item.input } : {}), ...(item.levels ? { levels: item.levels } : {}) });
  }
  // "This computer" there is the paired computer here, and this computer's id there is "this" here.
  const awake: ProfileAwake[] = [];
  for (const item of shared.awake ?? []) {
    const entry: ProfileAwake =
      item.computer === thisComputer ? { computer: context.peer.id, name: context.peer.name, mode: item.mode } : item.computer === context.me ? { computer: thisComputer, mode: item.mode } : item;
    if (!awake.some((other) => other.computer === entry.computer)) awake.push(entry);
  }
  const base = {
    id: shared.id,
    name: shared.name,
    saveAs: importName(
      shared.name,
      context.profiles.map((profile) => profile.name),
      context.peer.name,
      context.copyName,
    ),
    targets,
    left,
    ...(awake.length ? { awake } : {}),
    ...(shared.shortcut ? { shortcut: shared.shortcut } : {}),
    ...(shared.schedule ? { schedule: shared.schedule } : {}),
  };
  // A profile that had monitors and keeps none would be another profile: it stays out, even with Keep awake.
  if (!targets.length && (shared.targets.length > 0 || !awake.length)) return { ...base, status: "empty" };
  const wanted = effect(base);
  const existing = context.profiles.find((profile) => effect(profile) === wanted);
  return existing ? { ...base, status: "same", existing: existing.name } : { ...base, status: "ready" };
}

/** The profile saved here from a candidate: its monitors and Keep awake, without shortcut or hours. */
export function importedProfile(candidate: ImportCandidate, id: string): InputProfile {
  return { id, name: candidate.saveAs, targets: candidate.targets, ...(candidate.awake?.length ? { awake: candidate.awake } : {}) };
}
