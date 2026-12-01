import type { DisplayTarget, InputReadMode, Reading } from "../shared/monitor";
import { destinationInput, requestSwitch, verifySwitch, type InputDestination } from "../shared/inputSwitch";
const inputs = new Map<string, number>();

const fixtureTargets: DisplayTarget[] = [
  {
    id: "fixture:portrait",
    pathKnown: true,
    source: "TEST1",
    name: "Studio 27",
    connector: 10,
    bounds: { x: -1080, y: -280, width: 1080, height: 1920 },
    rotation: 2,
    hz: 75,
    physical: "TST:STUDIO27A",
  },
  { id: "fixture:primary", pathKnown: true, source: "TEST2", name: "Panel 24", connector: 5, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, rotation: 1, hz: 144, physical: "TST:PANEL24A" },
  { id: "fixture:right", pathKnown: true, source: "TEST3", name: "Panel 24", connector: 10, bounds: { x: 1920, y: 0, width: 1920, height: 1080 }, rotation: 1, hz: 60, physical: "TST:PANEL24B" },
  {
    id: "fixture:top",
    pathKnown: true,
    source: "TEST4",
    name: "Wide 25",
    connector: 10,
    bounds: { x: 240, y: -1080, width: 1920, height: 1080 },
    rotation: 1,
    hz: 165,
    physical: "TST:WIDE25A",
    hdr: true,
  },
];
// The second computer of the Sync test: the portrait screen again (same EDID key, another path) and one screen only it reaches.
const syncPeerTargets: DisplayTarget[] = [
  {
    id: "fixture:peer-portrait",
    pathKnown: true,
    source: "PEER1",
    name: "Studio 27",
    connector: 18,
    bounds: { x: -1080, y: 0, width: 1080, height: 1920 },
    rotation: 2,
    hz: 60,
    physical: "TST:STUDIO27A",
  },
  { id: "fixture:peer-field", pathKnown: true, source: "PEER2", name: "Field 15", connector: 10, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, rotation: 1, hz: 60, physical: "TST:FIELD15A" },
];
// A notebook: its own screen (internal connection, no name and no serial, as panels report) and one external monitor.
const builtInTargets: DisplayTarget[] = [
  { id: "fixture:panel", pathKnown: true, source: "NB1", name: "", connector: 0x80000000, bounds: { x: 0, y: 0, width: 1920, height: 1200 }, rotation: 1, hz: 60 },
  { ...fixtureTargets[1]!, bounds: { x: 1920, y: 0, width: 1920, height: 1080 } },
];
export function fixtureTopology(): DisplayTarget[] {
  if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "error") throw new Error("Simulated enumeration failure");
  if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "sync-peer") return syncPeerTargets;
  if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "built-in") return builtInTargets;
  if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "removed-after-switch" && inputs.has("fixture:primary")) return fixtureTargets.filter((target) => target.id !== "fixture:primary");
  if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "comeback") return fixtureTargets;
  return process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "empty" ? [] : fixtureTargets;
}
let firstProbe = true;
let firstPortraitRead = true;
export async function fixtureProbe(id: string, mode: InputReadMode = "full") {
  if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "port-cache") {
    const reading = fixtureReading(id);
    if (mode === "current") return { ...reading, advertised: null };
    if (mode === "ports") {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      return { ...reading, input: null };
    }
  }
  const delay = firstProbe ? 1400 : 200;
  firstProbe = false;
  await new Promise((resolve) => setTimeout(resolve, delay));
  if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "input-unverified" && id === "fixture:portrait" && firstPortraitRead) {
    firstPortraitRead = false;
    return { input: null, advertised: [1, 3], issue: "unreachable", at: Date.now() } satisfies Reading;
  }
  if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "verified-dp" && id === "fixture:portrait" && inputs.has(id)) {
    return { ...fixtureReading(id), input: null, issue: "unreachable" } satisfies Reading;
  }
  return fixtureReading(id);
}
const loaded = Date.now();
export function fixtureReading(id: string): Reading {
  if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "comeback" && id === "fixture:portrait" && !inputs.has(id) && Date.now() - loaded > 11_000)
    return { input: 15, advertised: [15, 17, 18], issue: null, at: Date.now() };
  if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "verified-dp" && id === "fixture:portrait")
    return { verifiedSamsungInputs: true, input: inputs.get(id) ?? 27, advertised: [1, 3], issue: null, at: Date.now() };
  if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "input-code-only" && id === "fixture:portrait") return { input: 6, advertised: null, portsUnavailable: true, issue: null, at: Date.now() };
  if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "input-conflict" && id === "fixture:primary") return { input: inputs.get(id) ?? 6, advertised: [1, 3], issue: null, at: Date.now() };
  if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "partial-after-switch" && inputs.has(id)) return { input: inputs.get(id)!, advertised: null, portsUnavailable: true, issue: null, at: Date.now() };
  if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "ports-unavailable" && id === "fixture:primary") return { input: 15, advertised: null, portsUnavailable: true, issue: null, at: Date.now() };
  if (id === "fixture:top") return { input: inputs.get(id) ?? 15, advertised: [15, 16, 17], issue: null, at: Date.now() };
  return id === "fixture:right" ? { input: null, advertised: null, issue: "unreachable", at: Date.now() } : { input: inputs.get(id) ?? 17, advertised: [15, 17, 18], issue: null, at: Date.now() };
}
export async function fixtureSwitch(id: string, name: string, input: InputDestination, allowed?: number[]) {
  // Among inputs the owner declared: the monitor's own list is not asked, only where it is now.
  if (typeof input === "number" && allowed) {
    if (!fixtureTopology().some((target) => target.id === id && target.name === name)) return "missingTarget";
    if (!allowed.includes(input)) return "unsupportedInput";
    const current = fixtureReading(id).input;
    if (current === input) return "alreadyActive";
    if (current === null || !allowed.includes(current)) return "inputUnverified";
    inputs.set(id, input);
    return verifySwitch(
      input,
      () => fixtureReading(id).input,
      () => Promise.resolve(),
    );
  }
  if (typeof input !== "number") {
    if (!fixtureReading(id).verifiedSamsungInputs || !fixtureTopology().some((t) => t.id === id && t.name === name)) return "unsupportedInput";
    const destination = destinationInput(input);
    if (fixtureReading(id).input === destination) return "alreadyActive";
    inputs.set(id, destination);
    return verifySwitch(
      destination,
      () => fixtureReading(id).input,
      () => Promise.resolve(),
    );
  }
  const sent = requestSwitch(
    input,
    fixtureReading(id),
    () => fixtureTopology().some((target) => target.id === id && target.name === name),
    () => {
      if (process.env.DESKSWITCH_FIXTURE_KEEP_INPUT !== "1") inputs.set(id, input);
      return true;
    },
  );
  return sent === "sentUnconfirmed"
    ? verifySwitch(
        input,
        () => (fixtureTopology().some((target) => target.id === id && target.name === name) ? fixtureReading(id).input : "missingTarget"),
        () => (process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "partial-after-switch" ? new Promise((resolve) => setTimeout(resolve, 400)) : Promise.resolve()),
      )
    : sent;
}
