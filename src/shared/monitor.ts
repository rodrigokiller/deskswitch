import { inputCode, inputMappingIssue, validInput, type InputMappingIssue, type SwitchStatus } from "./inputSwitch";
import type { OwnInputs } from "./monitorInputs";

const inputNames: Partial<Record<number, string>> = { 1: "VGA 1", 2: "VGA 2", 3: "DVI 1", 4: "DVI 2", 15: "DisplayPort 1", 16: "DisplayPort 2", 17: "HDMI 1", 18: "HDMI 2" };

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface DisplayTarget {
  id: string;
  pathKnown: boolean;
  name: string;
  source: string;
  connector: number;
  bounds: Bounds | null;
  rotation: number;
  hz: number | null;
  cachedPorts?: { advertised: number[]; at: number };
  // Manufacturer, product and serial from the EDID: the same screen seen by another computer has the same key.
  physical?: string;
  /** Windows HDR (advanced color) is on for this display. */
  hdr?: true;
  /** Inputs the owner declared for this monitor (see monitorInputs.ts); the main process attaches them. */
  own?: OwnInputs;
}
export const portCacheMaxAge = 7 * 24 * 60 * 60 * 1000;
export type InputReadMode = "full" | "current" | "ports";
export type ProbeIssue = "ambiguous" | "noPhysical" | "unreachable" | "unknownInput" | "changed" | "timeout" | "failed";
export interface PortReport {
  advertised: number[] | null;
  portsUnavailable?: true;
  portsAt?: number;
}
export interface Reading extends PortReport {
  verifiedSamsungInputs?: true;
  input: number | null;
  /** The whole answer to VCP 0x60, when it carries more than the input's byte. */
  raw?: number;
  issue: ProbeIssue | null;
  at: number;
}
export interface PortEvidence {
  lastPorts: number[];
  portsAt?: number;
  mappingIssue: InputMappingIssue | null;
}
export interface InventoryEntry extends PortEvidence {
  target: DisplayTarget;
  online: boolean;
  reading: Reading | null;
  stale: boolean;
  lastInput: number | null;
  pendingInput: number | null;
}

export function inputReading(raw: number | null, advertised: number[] | null, at: number): Reading {
  const input = inputCode(raw);
  const whole = raw !== null && raw !== input ? { raw } : {};
  if (validInput(input)) return { input, ...whole, advertised, at, issue: null };
  return { input: null, ...whole, advertised, at, issue: raw === null ? "unreachable" : "unknownInput" };
}

export function inspectInputs(readPorts: () => PortReport, readCurrent: () => number | null): Reading {
  const ports = readPorts();
  return { ...inputReading(readCurrent(), ports.advertised, Date.now()), ...ports };
}

export function portEvidence(previous: PortEvidence | undefined, reading: Reading): PortEvidence {
  const lastPorts = reading.advertised?.filter(validInput) ?? previous?.lastPorts ?? [];
  const observed = inputMappingIssue({ ...reading, advertised: lastPorts });
  if (!reading.advertised) {
    const unidentified = observed === "inputConflict" || (!lastPorts.length && validInput(reading.input));
    return { lastPorts, portsAt: previous?.portsAt, mappingIssue: previous?.mappingIssue ?? (unidentified ? "inputUnverified" : null) };
  }
  const sameList = previous && lastPorts.length === previous.lastPorts.length && lastPorts.every((code) => previous.lastPorts.includes(code));
  const retain = sameList && (previous.mappingIssue === "inputConflict" || observed === "inputUnverified");
  return { lastPorts, portsAt: reading.portsAt ?? previous?.portsAt, mappingIssue: retain ? previous.mappingIssue : observed };
}

export function withPortReading(entry: InventoryEntry, ports: PortReport): InventoryEntry {
  const current = entry.reading ?? { input: null, issue: null, at: Date.now() };
  const reading = { ...current, advertised: ports.advertised, portsUnavailable: ports.portsUnavailable, portsAt: ports.portsAt };
  return { ...entry, ...portEvidence(entry, reading), reading };
}

export function withReading(entry: InventoryEntry, reading: Reading): InventoryEntry {
  return { ...entry, ...portEvidence(entry, reading), reading, stale: false, lastInput: reading.input ?? entry.lastInput };
}

export function finishInputRequest(entry: InventoryEntry, input: number, status: SwitchStatus, at: number): InventoryEntry {
  if (entry.pendingInput !== input) return entry;
  if (status !== "switchConfirmed" && status !== "alreadyActive") return { ...entry, pendingInput: null, mappingIssue: status === "inputConflict" ? status : entry.mappingIssue };
  return {
    ...entry,
    pendingInput: null,
    stale: false,
    lastInput: input,
    reading: { ...(entry.reading?.verifiedSamsungInputs ? { verifiedSamsungInputs: true as const } : {}), input, advertised: null, issue: null, at },
  };
}

export function reconcile(previous: InventoryEntry[], targets: DisplayTarget[]): InventoryEntry[] {
  const known = new Map(previous.filter((entry) => entry.target.pathKnown).map((entry) => [entry.target.id, entry]));
  const active = targets.map((target) => {
    const candidate = known.get(target.id);
    const previousEntry = target.pathKnown && candidate?.target.name === target.name && candidate.target.connector === target.connector ? candidate : undefined;
    const reading = previousEntry?.reading ?? null;
    known.delete(target.id);
    return {
      target,
      online: true,
      reading,
      lastInput: previousEntry?.lastInput ?? null,
      lastPorts: previousEntry?.lastPorts.length ? previousEntry.lastPorts : (target.cachedPorts?.advertised ?? []),
      portsAt: previousEntry?.portsAt ?? target.cachedPorts?.at,
      mappingIssue: previousEntry?.mappingIssue ?? null,
      pendingInput: previousEntry?.pendingInput ?? null,
      stale: !!reading,
    };
  });
  return [...active, ...Array.from(known.values(), (entry) => ({ ...entry, online: false, stale: true, pendingInput: null }))];
}

export function vcpInputs(text: string): number[] | null {
  const tokens = text.toLowerCase().match(/[\da-z]+|[()]/g) ?? [];
  const start = tokens.findIndex((value, index) => value === "vcp" && tokens[index + 1] === "(");
  if (start < 0) return null;
  let depth = 1;
  for (let index = start + 2; index < tokens.length && depth; index++) {
    const token = tokens[index];
    if (depth === 1 && token === "60" && tokens[index + 1] === "(") {
      const inputs = new Set<number>();
      for (const value of tokens.slice(index + 2)) {
        if (value === ")") return inputs.size ? [...inputs] : null;
        // Two hex digits each; some monitors write them with no space between.
        if (!/^([\da-f]{2})+$/.test(value)) return null;
        for (const code of value.match(/../g)!) inputs.add(parseInt(code, 16));
      }
      return null;
    }
    if (token === "(") depth++;
    if (token === ")") depth--;
  }
  return null;
}

// The one Samsung tested on the bench answers 15, 27 and 5 for DisplayPort, USB-C and HDMI, whatever its list says
// (HDMI proven there and back from DisplayPort on 01/12/2026, with the owner watching the screen). USB-C carries
// DisplayPort: Windows reports it as DisplayPort, or as a USB tunnel over USB4 and Thunderbolt, as on a notebook.
// Windows' connection types for a screen built into the computer: LVDS, embedded DisplayPort, embedded UDI, internal.
const builtInConnectors = new Set([6, 11, 13, 0x80000000]);
/** A notebook's own screen: it has no inputs to switch and does not answer DDC/CI, by design. */
export function isBuiltIn(target: Pick<DisplayTarget, "connector">) {
  return builtInConnectors.has(target.connector >>> 0);
}

export const verifiedSamsung = { physical: "SAM:HNMX200072", name: "LS27A600U" } as const;
const displayPortConnectors = new Set([10, 18]);
export function isVerifiedSamsungTarget(target: Pick<DisplayTarget, "connector" | "name" | "physical">) {
  return target.physical === verifiedSamsung.physical && target.name === verifiedSamsung.name && displayPortConnectors.has(target.connector);
}

/** The inputs proven on that Samsung, in the order its keys show them. */
export const verifiedSamsungPorts: readonly number[] = [15, 27, 5];
export function samsungInputLabel(code: number): string | undefined {
  return code === 15 ? "DisplayPort" : code === 27 ? "USB-C" : code === 5 ? "HDMI" : undefined;
}

export function inputLabel(code: number, raw = false): string {
  return (!raw && inputNames[code]) || `VCP 0x${code.toString(16).toUpperCase().padStart(2, "0")}`;
}
