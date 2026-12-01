import koffi from "koffi";
import { setTimeout as wait } from "node:timers/promises";
import { topology, wide } from "./topology";
import { destinationInput, inputCode, requestSwitch, verifySwitch, verifiedSamsungReadDelays, type InputDestination, type SwitchStatus } from "../../shared/inputSwitch";
import { isVerifiedSamsung } from "./verifiedSamsung";
import { inputReading, inspectInputs, vcpInputs, verifiedSamsungPorts, type InputReadMode, type PortReport, type Reading, type ProbeIssue } from "../../shared/monitor";
import { measuredLevel, type DdcFeature } from "../../shared/imageLevels";

const user = koffi.load("user32.dll"),
  dx = koffi.load("dxva2.dll");
const callbackType = koffi.proto("int __stdcall DisplayVisitor(void *, void *, void *, intptr_t)");
const enumerate = user.func("int __stdcall EnumDisplayMonitors(void *, void *, DisplayVisitor *, intptr_t)");
const monitorInfo = user.func("int __stdcall GetMonitorInfoW(void *, void *)");
const countPhysical = dx.func("int __stdcall GetNumberOfPhysicalMonitorsFromHMONITOR(void *, void *)");
const getPhysical = dx.func("int __stdcall GetPhysicalMonitorsFromHMONITOR(void *, uint32_t, void *)");
const release = dx.func("int __stdcall DestroyPhysicalMonitors(uint32_t, void *)");
const getVcp = dx.func("int __stdcall GetVCPFeatureAndVCPFeatureReply(void *, uint8_t, void *, void *, void *)");
const setVcp = dx.func("int __stdcall SetVCPFeature(void *, uint8_t, uint32_t)");
const getLength = dx.func("int __stdcall GetCapabilitiesStringLength(void *, void *)");
const getCapabilities = dx.func("int __stdcall CapabilitiesRequestAndCapabilitiesReply(void *, void *, uint32_t)");

export interface NativeObservation {
  call(name: string, invoke: () => number): number;
  acquired(logical: bigint, physical: unknown, description: string): void;
}

function call(observer: NativeObservation | undefined, name: string, invoke: () => number) {
  return observer ? observer.call(name, invoke) : invoke();
}

function unavailable(issue: ProbeIssue): Reading {
  return { at: Date.now(), input: null, advertised: null, issue };
}

export interface OpenMonitor {
  handle: unknown;
  /** The PHYSICAL_MONITOR array to hand back to DestroyPhysicalMonitors. */
  physical: Buffer;
  source: string;
  name: string;
}

/** Opens the one physical monitor behind a listed target. The caller releases it with closeMonitor(). */
export function openMonitor(id: string, name: string | null, observer?: NativeObservation): OpenMonitor | ProbeIssue {
  const targets = topology(),
    target = targets.find((item) => item.pathKnown && item.id === id);
  if (!target || (name !== null && target.name !== name)) return "changed";
  if (!target.source || targets.filter((item) => item.source === target.source).length !== 1) return "ambiguous";
  const matches: bigint[] = [];
  const ok = call(observer, "EnumDisplayMonitors", () =>
    enumerate(
      null,
      null,
      (handle: bigint) => {
        const info = Buffer.alloc(104);
        info.writeUInt32LE(info.length);
        if (monitorInfo(handle, info) && wide(info, 40) === target.source) matches.push(handle);
        return 1;
      },
      0,
    ),
  );
  if (!ok || matches.length !== 1) return matches.length > 1 ? "ambiguous" : "noPhysical";
  const count = Buffer.alloc(4);
  if (!call(observer, "GetNumberOfPhysicalMonitorsFromHMONITOR", () => countPhysical(matches[0], count)) || !count.readUInt32LE()) return "noPhysical";
  if (count.readUInt32LE() !== 1) return "ambiguous";
  const pointerSize = koffi.sizeof("void *"),
    physical = Buffer.alloc(pointerSize + 256);
  if (!call(observer, "GetPhysicalMonitorsFromHMONITOR", () => getPhysical(matches[0], 1, physical))) return "noPhysical";
  const handle = koffi.decode(physical, "void *");
  observer?.acquired(matches[0]!, handle, wide(physical, pointerSize));
  return { handle, physical, source: target.source, name: target.name };
}

export function closeMonitor(open: OpenMonitor, observer?: NativeObservation) {
  call(observer, "DestroyPhysicalMonitors", () => release(1, open.physical));
}

/** The listed target still sits on the same source, path and model. */
export function sameMonitor(id: string, open: Pick<OpenMonitor, "source" | "name">) {
  const after = topology().filter((item) => item.source === open.source);
  return after.length === 1 && after[0]?.pathKnown === true && after[0].id === id && after[0].name === open.name;
}

export function withMonitor<Result>(
  id: string,
  name: string | null,
  unavailable: (issue: ProbeIssue) => Result,
  work: (handle: unknown, sameTarget: () => boolean) => Result,
  observer?: NativeObservation,
): Result {
  const open = openMonitor(id, name, observer);
  if (typeof open === "string") return unavailable(open);
  try {
    return work(open.handle, () => sameMonitor(id, open));
  } finally {
    closeMonitor(open, observer);
  }
}

const levelCodes = { brightness: 0x10, contrast: 0x12 } as const;
export function readLevel(handle: unknown, feature: DdcFeature) {
  const current = Buffer.alloc(4),
    max = Buffer.alloc(4);
  return getVcp(handle, levelCodes[feature], null, current, max) ? measuredLevel(current.readUInt32LE(), max.readUInt32LE()) : null;
}
export function sendLevel(handle: unknown, feature: DdcFeature, value: number) {
  return !!setVcp(handle, levelCodes[feature], value);
}

export function readInput(handle: unknown, observer?: NativeObservation) {
  const current = Buffer.alloc(4);
  const max = Buffer.alloc(4);
  return call(observer, "GetVCPFeatureAndVCPFeatureReply", () => getVcp(handle, 0x60, null, current, max)) ? current.readUInt32LE() : null;
}
// Some monitors drop a DDC/CI reply now and then: the bench Samsung, with a notebook also on its USB-C, answered 6 reads
// in 10 over the desktop's DisplayPort, the others failing in about 65 ms. A read with no answer is tried again a moment
// later on the same handle. This runs in the monitor process, so the short wait holds up nothing else.
const readTries = 4;
const readGapMs = 150;
/** Between the last read and a write to the same monitor. */
const writeGapMs = 60;
const pause = (ms: number) => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
export function readInputSteady(handle: unknown, observer?: NativeObservation) {
  for (let attempt = 0; attempt < readTries; attempt++) {
    if (attempt) pause(readGapMs);
    const value = readInput(handle, observer);
    if (value !== null) return value;
  }
  return null;
}
function readPorts(handle: unknown, observer?: NativeObservation): PortReport {
  const length = Buffer.alloc(4);
  if (call(observer, "GetCapabilitiesStringLength", () => getLength(handle, length)) && length.readUInt32LE() > 0 && length.readUInt32LE() <= 65536) {
    const contents = Buffer.alloc(length.readUInt32LE());
    if (call(observer, "CapabilitiesRequestAndCapabilitiesReply", () => getCapabilities(handle, contents, contents.length))) return { advertised: vcpInputs(contents.toString("ascii")) };
  }
  return { advertised: null, portsUnavailable: true };
}
export function advertisedInputs(handle: unknown, observer?: NativeObservation) {
  return readPorts(handle, observer).advertised;
}
function inspect(handle: unknown): Reading {
  return inspectInputs(
    () => readPorts(handle),
    () => readInputSteady(handle),
  );
}
export function sendInputOnce(handle: unknown, input: number, observer?: NativeObservation) {
  return !!call(observer, "SetVCPFeature", () => setVcp(handle, 0x60, input));
}
export async function probe(id: string, mode: InputReadMode = "full", name: string | null = null): Promise<Reading> {
  const verified = mode !== "ports" && isVerifiedSamsung(id);
  const sample = (previous?: Reading) =>
    withMonitor(id, name, unavailable, (handle, sameTarget) => {
      const ports = mode === "current" ? { advertised: null } : previous?.advertised ? previous : readPorts(handle);
      const input = mode === "ports" ? null : (readInputSteady(handle) ?? previous?.input ?? null);
      const report = { advertised: ports.advertised, ...(ports.portsUnavailable ? { portsUnavailable: true as const } : {}) };
      const reading = { ...inputReading(input, report.advertised, Date.now()), ...report };
      if (mode === "ports") reading.issue = null;
      return sameTarget() ? reading : unavailable("changed");
    });
  let reading = sample();
  if (reading.portsUnavailable || reading.issue === "unreachable") {
    await wait(600);
    reading = sample(reading);
  }
  if (verified && (!reading.issue || reading.issue === "unreachable" || reading.issue === "unknownInput")) reading.verifiedSamsungInputs = true;
  return reading;
}
async function switchVerifiedSamsung(id: string, name: string, destination: number): Promise<SwitchStatus> {
  if (!isVerifiedSamsung(id)) return "missingTarget";
  let current: number | null = null;
  for (let i = 0; i < 4 && current === null; i++) {
    if (i) await wait(750);
    current = withMonitor(
      id,
      name,
      () => null,
      (handle, same) => (same() ? inputCode(readInputSteady(handle)) : null),
    );
  }
  if (current === destination) return "alreadyActive";
  // Sent only from an input this monitor was proven on, read now: never blind.
  if (current === null || !verifiedSamsungPorts.includes(current)) return "inputUnverified";
  await wait(1100);
  if (!isVerifiedSamsung(id)) return "missingTarget";
  return withMonitor<SwitchStatus>(
    id,
    name,
    () => "missingTarget",
    (handle, same) => {
      if (!same()) return "missingTarget";
      return sendInputOnce(handle, destination) ? "sentUnconfirmed" : "writeFailed";
    },
  );
}
// A monitor with inputs its owner declared: its own list is not asked. The write goes only from an input among the
// allowed ones, read now, and is confirmed by reading again like any other.
async function changeOwnInput(id: string, name: string, input: number, allowed: number[]): Promise<SwitchStatus> {
  if (!allowed.includes(input)) return "unsupportedInput";
  let current: number | null = null;
  for (let i = 0; i < 4 && current === null; i++) {
    if (i) await wait(750);
    current = withMonitor(
      id,
      name,
      () => null,
      (handle, same) => (same() ? inputCode(readInputSteady(handle)) : null),
    );
  }
  if (current === input) return "alreadyActive";
  if (current === null || !allowed.includes(current)) return "inputUnverified";
  const sent = withMonitor<SwitchStatus>(
    id,
    name,
    () => "missingTarget",
    (handle, same) => {
      if (!same()) return "missingTarget";
      pause(writeGapMs);
      return sendInputOnce(handle, input) ? "sentUnconfirmed" : "writeFailed";
    },
  );
  if (sent !== "sentUnconfirmed") return sent;
  return verifySwitch(
    input,
    () =>
      withMonitor<number | null | "missingTarget">(
        id,
        name,
        () => "missingTarget",
        (handle, sameTarget) => {
          if (!sameTarget()) return "missingTarget";
          const value = readInputSteady(handle);
          return sameTarget() ? value : "missingTarget";
        },
      ),
    wait,
  );
}
export async function changeInput(id: string, name: string, input: InputDestination, allowed?: number[]): Promise<SwitchStatus> {
  if (typeof input === "number" && allowed) return changeOwnInput(id, name, input, allowed);
  const verified = typeof input !== "number";
  const expected = destinationInput(input);
  const sent = verified ? await switchVerifiedSamsung(id, name, expected) : await switchAdvertisedInput(id, name, input);
  if (sent !== "sentUnconfirmed") return sent;
  return verifySwitch(
    expected,
    () =>
      withMonitor<number | null | "missingTarget">(
        id,
        name,
        () => "missingTarget",
        (handle, sameTarget) => {
          if (!sameTarget()) return "missingTarget";
          const value = readInputSteady(handle);
          return sameTarget() ? value : "missingTarget";
        },
      ),
    wait,
    verified ? verifiedSamsungReadDelays : undefined,
    verified,
  );
}

async function switchAdvertisedInput(id: string, name: string, input: number): Promise<SwitchStatus> {
  const attempt = () =>
    withMonitor<SwitchStatus>(
      id,
      name,
      () => "missingTarget",
      (handle, sameTarget) =>
        requestSwitch(input, inspect(handle), sameTarget, () => {
          // The write follows a read on the same bus: a monitor still busy with the answer may drop it.
          pause(writeGapMs);
          return sendInputOnce(handle, input);
        }),
    );
  const first = attempt();
  if (first !== "portsUnavailable" && first !== "inputUnverified") return first;
  await wait(600);
  return attempt();
}
