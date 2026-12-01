import { validInput, type InputMappingIssue } from "./inputSwitch";
import type { DisplayTarget, InventoryEntry } from "./monitor";

// Inputs the owner declares for a monitor whose own list is wrong, short or missing. Each is a VCP code with the name
// it goes by. A code is best taken from a reading (switch the monitor by its own buttons, then add the current input);
// one typed by hand stays marked until this computer reads it there. With declared inputs the app writes to them too,
// and only when the monitor's current reading is one of the inputs it is switched among: never blind.

export interface OwnInput {
  code: number;
  label: string;
  /** When this computer last found the monitor on this input, if it ever did. */
  seenAt?: number;
}
export interface OwnInputs {
  /** The owner's inputs stand in place of the monitor's list; otherwise they come after it. */
  replace: boolean;
  inputs: OwnInput[];
}
/** The saved entry of one monitor: by its physical key when it has one, by path and model otherwise. */
export interface MonitorInputs extends OwnInputs {
  path: string;
  name: string;
  physical?: string;
}

export const maxOwnInputs = 16;
export const maxInputLabel = 24;

export function validInputLabel(value: unknown): value is string {
  return typeof value === "string" && !!value && value === value.trim() && value.length <= maxInputLabel && !/[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/u.test(value);
}
function ownInput(value: unknown): OwnInput | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (!validInput(item.code) || !validInputLabel(item.label)) return null;
  if (item.seenAt !== undefined && (typeof item.seenAt !== "number" || !Number.isFinite(item.seenAt) || item.seenAt <= 0)) return null;
  return { code: item.code, label: item.label, ...(item.seenAt !== undefined ? { seenAt: item.seenAt } : {}) };
}
/** What a page sends or a file holds, kept only when every input is in shape and no code or name repeats. */
export function ownInputs(value: unknown): OwnInputs | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (typeof item.replace !== "boolean" || !Array.isArray(item.inputs) || !item.inputs.length || item.inputs.length > maxOwnInputs) return null;
  const inputs: OwnInput[] = [];
  for (const raw of item.inputs) {
    const input = ownInput(raw);
    if (!input || inputs.some((other) => other.code === input.code || other.label.toLocaleLowerCase() === input.label.toLocaleLowerCase())) return null;
    inputs.push(input);
  }
  return { replace: item.replace, inputs };
}
export function isMonitorInputs(value: unknown): value is MonitorInputs {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (typeof item.path !== "string" || !item.path.trim() || item.path.length > 512 || typeof item.name !== "string" || !item.name.trim() || item.name.length > 128) return false;
  if (item.physical !== undefined && (typeof item.physical !== "string" || !item.physical || item.physical.length > 96)) return false;
  const own = ownInputs(item);
  // Stored exactly as checked: nothing rides along.
  return !!own && JSON.stringify(own.inputs) === JSON.stringify(item.inputs) && Object.keys(item).every((key) => ["path", "name", "physical", "replace", "inputs"].includes(key));
}

type Identity = Pick<DisplayTarget, "id" | "name" | "physical">;
/** Two computers, or two cables, see one monitor under different paths: its physical key says it is the same one. */
function sameMonitor(saved: Pick<MonitorInputs, "path" | "name" | "physical">, target: Identity) {
  if (saved.physical && target.physical) return saved.physical === target.physical;
  return saved.path.toLowerCase() === target.id.toLowerCase() && saved.name === target.name;
}
export function inputsFor(list: MonitorInputs[], target: Identity): MonitorInputs | undefined {
  return list.find((item) => sameMonitor(item, target));
}
/** The list with this monitor's entry set, or removed when there is nothing to keep. */
export function withInputs(list: MonitorInputs[], target: Identity, own: OwnInputs | null): MonitorInputs[] {
  const rest = list.filter((item) => !sameMonitor(item, target));
  return own ? [...rest, { path: target.id, name: target.name, ...(target.physical ? { physical: target.physical } : {}), replace: own.replace, inputs: own.inputs }] : rest;
}

/** The inputs a monitor is switched among: the owner's, in place of the ones it advertises or after them. */
export function effectivePorts(own: OwnInputs, advertised: readonly number[]): number[] {
  const codes = own.inputs.map((input) => input.code);
  return own.replace ? codes : [...new Set([...advertised, ...codes])];
}
export function ownLabel(own: OwnInputs | undefined, code: number): string | undefined {
  return own?.inputs.find((input) => input.code === code)?.label;
}
/** Declared and never read on the monitor: the key stays dashed. */
export function unseenInput(own: OwnInputs | undefined, code: number): boolean {
  const input = own?.inputs.find((item) => item.code === code);
  return !!input && input.seenAt === undefined;
}
/** The entry with the code marked as read now, or null when it is not declared or was seen before: nothing to save. */
export function markSeen<Entry extends OwnInputs>(own: Entry, code: number, at: number): Entry | null {
  const input = own.inputs.find((item) => item.code === code);
  if (!input || input.seenAt !== undefined) return null;
  return { ...own, inputs: own.inputs.map((item) => (item === input ? { ...item, seenAt: at } : item)) };
}

/** What a monitor's keys and gates go by: the owner's inputs when it has any, its own evidence otherwise. The bench
 * Samsung keeps its own path, proven before any of this. */
export function entryInputs(entry: Pick<InventoryEntry, "target" | "lastPorts" | "mappingIssue" | "reading">): { ports: number[]; issue: InputMappingIssue | null; own: OwnInputs | undefined } {
  const own = entry.target.own;
  if (!own || entry.reading?.verifiedSamsungInputs) return { ports: entry.lastPorts, issue: entry.mappingIssue, own: undefined };
  const ports = effectivePorts(own, entry.lastPorts);
  const read = entry.reading && !entry.reading.issue && validInput(entry.reading.input) ? entry.reading.input : null;
  // On an input nobody declared, nothing is sent: the owner adds it first.
  return { ports, issue: read !== null && !ports.includes(read) ? "inputUnverified" : null, own };
}
