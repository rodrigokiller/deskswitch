import { inputLabel, type InventoryEntry } from "./monitor";
import { imageFeatures, isLevelValue, sdrMax, type ImageFeature } from "./imageLevels";
import { legacyProfileShortcut } from "./shortcuts";
import { awakeDurations, untilIn, type AwakeManual } from "./awake";

export type AssignmentLevels = Partial<Record<ImageFeature, number>>;
/** What a profile does to one monitor: switch the input, set picture levels, or both. Anything left out is kept. */
export interface Assignment {
  path: string;
  name: string;
  input?: number;
  levels?: AssignmentLevels;
}
export type InputAssignment = Assignment & { input: number };
export type ProfileAwakeMode = "off" | "on" | (typeof awakeDurations)[number];
export const profileAwakeModes: readonly ProfileAwakeMode[] = ["off", ...awakeDurations, "on"];
/** This computer in a profile's Keep awake list; any other entry names a paired computer by its id. */
export const thisComputer = "this";
/** Keep awake a profile sets on one computer when it is applied. */
export interface ProfileAwake {
  computer: string;
  /** A paired computer's name when the profile was saved, shown if it is unpaired later. */
  name?: string;
  mode: ProfileAwakeMode;
}
/** A profile that applies itself at a time of day on chosen days, while DeskSwitch runs. Off unless the owner sets it. */
export interface ProfileSchedule {
  /** 0 for Sunday. */
  days: number[];
  /** Minutes after midnight, local clock. */
  at: number;
}
export interface InputProfile {
  id: string;
  name: string;
  /** Monitors it changes; empty when the profile only sets Keep awake. */
  targets: Assignment[];
  /** A global shortcut as an accelerator ("Ctrl+Alt+Shift+1"). */
  shortcut?: string;
  awake?: ProfileAwake[];
  schedule?: ProfileSchedule;
}
export interface ProfileListing {
  profiles: InputProfile[];
  unavailableShortcuts: string[];
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object";
}
function string(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit;
}
function validInputCode(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 255;
}
function validLevels(value: unknown): value is AssignmentLevels {
  if (!record(value) || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length > 0 && keys.every((key) => (imageFeatures as readonly string[]).includes(key) && isLevelValue(value[key]) && (key !== "sdr" || (value[key] as number) <= sdrMax));
}
function validAwake(value: unknown): value is ProfileAwake[] {
  if (!Array.isArray(value) || !value.length || value.length > 16) return false;
  const computers = new Set<string>();
  return value.every((item) => {
    if (!record(item) || !string(item.computer, 64) || computers.has(item.computer)) return false;
    if (item.name !== undefined && !string(item.name, 64)) return false;
    if (!(profileAwakeModes as readonly unknown[]).includes(item.mode) || Object.keys(item).some((key) => key !== "computer" && key !== "name" && key !== "mode")) return false;
    computers.add(item.computer);
    return true;
  });
}
function validSchedule(value: unknown): value is ProfileSchedule {
  if (!record(value) || Object.keys(value).some((key) => key !== "days" && key !== "at")) return false;
  const { days, at } = value;
  if (!Array.isArray(days) || !days.length || days.length > 7 || new Set(days).size !== days.length) return false;
  return days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6) && Number.isInteger(at) && (at as number) >= 0 && (at as number) < 1440;
}
export function isProfile(value: unknown): value is InputProfile {
  if (!record(value) || !string(value.id, 64) || !string(value.name, 64) || !Array.isArray(value.targets) || value.targets.length > 128) return false;
  if (value.awake !== undefined && !validAwake(value.awake)) return false;
  if (value.schedule !== undefined && !validSchedule(value.schedule)) return false;
  // A profile changes something: a monitor, or Keep awake somewhere.
  if (!value.targets.length && value.awake === undefined) return false;
  // Older lists kept a digit for Ctrl+Alt+Shift+1 to 9; upgradeProfile() turns it into the combination.
  if (value.shortcut !== undefined && !legacyProfileShortcut(value.shortcut)) return false;
  const paths = new Set<string>();
  return value.targets.every((item) => {
    if (!record(item) || !string(item.path, 512) || typeof item.name !== "string" || item.name.length > 128 || paths.has(item.path)) return false;
    if (item.input !== undefined && !validInputCode(item.input)) return false;
    if (item.levels !== undefined && !validLevels(item.levels)) return false;
    if (item.input === undefined && item.levels === undefined) return false;
    paths.add(item.path);
    return true;
  });
}
/** The stored shape: the shortcut as its normalized combination. */
export function upgradeProfile(profile: InputProfile): InputProfile {
  if (profile.shortcut === undefined) return profile;
  const shortcut = legacyProfileShortcut(profile.shortcut);
  const { shortcut: _old, ...rest } = profile;
  return shortcut ? { ...rest, shortcut } : rest;
}
/** A scheduled time counts only if it just passed: one missed while the computer slept or the app was closed is not
 * made up later (a night profile never fires in the morning). */
export const scheduleGraceMs = 120_000;
/** Profiles whose time came between two looks at the clock (after `from`, up to `to`), on one of their days. */
export function dueProfiles(profiles: InputProfile[], from: number, to: number): InputProfile[] {
  const after = Math.max(from, to - scheduleGraceMs);
  return profiles.filter(({ schedule }) => {
    if (!schedule) return false;
    // Today's time, or yesterday's when the look spans midnight.
    for (const offset of [0, -1]) {
      const time = new Date(to);
      time.setDate(time.getDate() + offset);
      time.setHours(0, schedule.at, 0, 0);
      if (time.getTime() > after && time.getTime() <= to && schedule.days.includes(time.getDay())) return true;
    }
    return false;
  });
}
/** The manual mode a profile's entry sets, timed from now. */
/** The profiles to list while Keep awake is hidden: one that only sets Keep awake stays out of sight. It still works by
 * its shortcut and its hours. */
export function listedProfiles<Item extends Pick<InputProfile, "targets">>(profiles: Item[], awakeHidden: boolean): Item[] {
  return awakeHidden ? profiles.filter((profile) => profile.targets.length > 0) : profiles;
}
export function profileAwakeManual(mode: ProfileAwakeMode, now: number): AwakeManual {
  return mode === "off" ? { mode: "off" } : mode === "on" ? { mode: "on" } : untilIn(now, mode);
}
export function hasInput<Item extends Assignment>(assignment: Item): assignment is Item & { input: number } {
  return assignment.input !== undefined;
}
/** The picture levels of an assignment, in the order the panel shows them. */
export function assignmentLevels(assignment: Assignment): [ImageFeature, number][] {
  return imageFeatures.flatMap((feature) => (assignment.levels?.[feature] !== undefined ? [[feature, assignment.levels[feature]!] as [ImageFeature, number]] : []));
}
export function matchedEntry(assignment: Assignment, entries: InventoryEntry[]) {
  const matches = entries.filter((entry) => entry.online && entry.target.pathKnown && entry.target.id === assignment.path && entry.target.name === assignment.name);
  return matches.length === 1 ? matches[0] : undefined;
}

export function assignmentInputLabel(assignment: InputAssignment, entries: InventoryEntry[]) {
  const entry = entries.find((item) => item.target.pathKnown && item.target.id === assignment.path && item.target.name === assignment.name);
  return inputLabel(assignment.input, !entry || !!entry.mappingIssue);
}
