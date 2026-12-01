import { panelKey } from "./edid";
import { validInput } from "./inputSwitch";
import { validInputLabel } from "./monitorInputs";
import { isAwakeSummary, type AwakeSummary } from "./awake";

// DeskSwitch Sync as the renderer sees it, and the checks on what a paired computer sends about its monitors.
// Monitors are matched across computers by their physical key (EDID manufacturer, product and serial), never by path.

export interface SyncMonitor {
  physical: string;
  model: string;
  alias?: string;
  /** The input this computer confirmed by its last reading, or null. */
  input: number | null;
  /** Inputs this computer can switch to on that monitor. */
  inputs: number[];
  /** When that computer last sent a switch to it (absent before 0.24.0): a switch someone asked for. */
  switchedAt?: number;
  /** Names the owner gave inputs of this monitor on that computer (from 0.39.0). */
  labels?: { input: number; label: string }[];
}
export interface SyncComputer {
  physical: string;
  input: number;
  computer: string;
}
export interface PeerState {
  monitors: SyncMonitor[];
  computers: SyncComputer[];
  /** Keep awake on that computer (absent from versions before 0.18.0). */
  awake?: AwakeSummary;
  /** DeskSwitch Input: that computer takes keyboard and mouse from paired computers (absent before 0.28.0). */
  input?: { accepts: boolean };
  /** DeskSwitch Clipboard: that computer takes copies from paired computers (absent before 0.29.0). */
  clipboard?: { accepts: boolean };
  /** That computer hands its profiles over to be copied (absent before 0.37.0). */
  profiles?: true;
  /** The DeskSwitch version running there (absent before 0.38.0). */
  version?: string;
  at: number;
}
export interface SyncDevice {
  id: string;
  name: string;
  address: string;
  paired: boolean;
}
export interface SyncPeer {
  id: string;
  name: string;
  online: boolean;
  state: PeerState | null;
}
export interface SyncPairing {
  id: string;
  name: string;
  role: "initiator" | "responder";
  /** connecting → confirm (codes on both screens) → waiting (this side confirmed) → done or failed. */
  stage: "connecting" | "confirm" | "waiting" | "done" | "failed";
  code: string | null;
}
export interface SyncView {
  enabled: boolean;
  me: { id: string; name: string };
  devices: SyncDevice[];
  peers: SyncPeer[];
  pairing: SyncPairing | null;
  /** The network ports could not be opened (in use, or blocked). */
  problem?: "network";
}

export const emptySyncView: SyncView = { enabled: false, me: { id: "", name: "" }, devices: [], peers: [], pairing: null };

const text = (value: unknown, max: number): value is string => typeof value === "string" && value.length > 0 && value.length <= max;

/** Input names a peer sends for one monitor: kept when all are in shape, dropped whole otherwise. */
function labels(value: unknown): { input: number; label: string }[] | null {
  if (!Array.isArray(value) || !value.length || value.length > 16) return null;
  const list = value as Record<string, unknown>[];
  if (!list.every((item) => item && typeof item === "object" && validInput(item.input) && validInputLabel(item.label))) return null;
  return list.map((item) => ({ input: item.input as number, label: item.label as string }));
}
// A peer before 0.39.0 names no inputs: it marks the one monitor whose three codes it knows by another name.
const earlierNames = [
  { input: 15, label: "DisplayPort" },
  { input: 27, label: "USB-C" },
  { input: 5, label: "HDMI" },
];
/** The state a peer sends, kept only if every field is in shape and within limits. */
export function peerState(value: unknown): PeerState | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (!Array.isArray(item.monitors) || item.monitors.length > 32 || !Array.isArray(item.computers) || item.computers.length > 256) return null;
  if (typeof item.at !== "number" || !Number.isFinite(item.at)) return null;
  const monitors: SyncMonitor[] = [];
  for (const raw of item.monitors as Record<string, unknown>[]) {
    if (!raw || !text(raw.physical, 96) || !text(raw.model, 128)) return null;
    if (raw.alias !== undefined && !text(raw.alias, 64)) return null;
    if (raw.input !== null && !validInput(raw.input)) return null;
    if (!Array.isArray(raw.inputs) || raw.inputs.length > 32 || !raw.inputs.every(validInput)) return null;
    if (raw.switchedAt !== undefined && (typeof raw.switchedAt !== "number" || !Number.isFinite(raw.switchedAt))) return null;
    const named = labels(raw.labels) ?? (raw.verified === true ? earlierNames : null);
    monitors.push({
      // A peer on an earlier version sends keys with the product code; they are read as the monitor's key.
      physical: panelKey(raw.physical as string),
      model: raw.model,
      ...(raw.alias ? { alias: raw.alias as string } : {}),
      input: raw.input as number | null,
      inputs: raw.inputs as number[],
      ...(typeof raw.switchedAt === "number" ? { switchedAt: raw.switchedAt } : {}),
      ...(named ? { labels: named } : {}),
    });
  }
  const computers: SyncComputer[] = [];
  for (const raw of item.computers as Record<string, unknown>[]) {
    if (!raw || !text(raw.physical, 96) || !validInput(raw.input) || !text(raw.computer, 64)) return null;
    computers.push({ physical: panelKey(raw.physical as string), input: raw.input as number, computer: raw.computer });
  }
  if (item.awake !== undefined && !isAwakeSummary(item.awake)) return null;
  const input = item.input as Record<string, unknown> | undefined;
  if (input !== undefined && (!input || typeof input !== "object" || typeof input.accepts !== "boolean")) return null;
  const clipboard = item.clipboard as Record<string, unknown> | undefined;
  if (clipboard !== undefined && (!clipboard || typeof clipboard !== "object" || typeof clipboard.accepts !== "boolean")) return null;
  const awake = item.awake as AwakeSummary | undefined;
  return {
    monitors,
    computers,
    ...(awake ? { awake: { active: awake.active, manual: awake.manual, until: awake.until, reasons: [...awake.reasons], blocked: awake.blocked } } : {}),
    ...(input ? { input: { accepts: input.accepts as boolean } } : {}),
    ...(clipboard ? { clipboard: { accepts: clipboard.accepts as boolean } } : {}),
    ...(item.profiles === true ? { profiles: true as const } : {}),
    ...(typeof item.version === "string" && /^\d{1,4}\.\d{1,5}\.\d{1,6}$/.test(item.version) ? { version: item.version } : {}),
    at: item.at,
  };
}

/** The six digits as both screens show them: two groups of three. */
export function pairingCode(code: string) {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}
