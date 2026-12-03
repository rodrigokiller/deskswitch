import type { KeyStroke, MouseButton } from "./input";

// The lock screen service: an optional Windows service (service/DeskSwitchLockService.cs) that lets keyboard and mouse
// sent by a paired computer reach this computer's password screen. Windows keeps every program of the user out of
// that screen; the service, installed by an administrator, plays there what the app hands it, and only while the
// session is locked.

/** The version of the service this app carries. It must match Info.Version in the service's source. */
export const lockServiceVersion = "1.0.1";
/** The shape of the records below. The service says its own when the app connects. */
export const lockProtocol = 1;
export const lockRecordSize = 12;
/** The pipe the service's helper serves in a locked session. */
export const lockPipe = (session: number) => `\\\\.\\pipe\\DeskSwitchLock.${session}`;

export type LockServiceState = "absent" | "stopped" | "running";
export interface LockServiceView {
  /** This build can install it: the installed app, on Windows. */
  available: boolean;
  state: LockServiceState;
  /** The installed version, when it could be read. */
  version: string | null;
  /** Installed, but not the version this app carries. */
  outdated: boolean;
  busy: "installing" | "removing" | null;
  /** The last request: the administrator prompt was refused, the service's file was gone right after the copy (what
   * security software does to it), or it did not work. */
  problem: "declined" | "removed" | "failed" | null;
  /** The Windows error the service's own program ended with, when it said one. */
  code: number | null;
}
export const emptyLockService: LockServiceView = { available: false, state: "absent", version: null, outdated: false, busy: null, problem: null, code: null };

/** The service's program ends with 2 when its copied file was gone before it could start. */
export const lockFileGone = 2;

export function lockServiceView(
  available: boolean,
  status: { state: LockServiceState; version: string | null },
  busy: LockServiceView["busy"],
  problem: LockServiceView["problem"],
  code: number | null = null,
): LockServiceView {
  return {
    available,
    state: status.state,
    version: status.version,
    outdated: status.state !== "absent" && status.version !== null && status.version !== lockServiceVersion,
    busy,
    problem,
    code: problem ? code : null,
  };
}

/** What the app hands the service. A move says where the cursor goes over the whole desktop, 0 to 65535 each way. */
export type LockEvent =
  { k: "move"; nx: number; ny: number } | { k: "button"; button: MouseButton; down: boolean } | { k: "wheel"; delta: number; horizontal: boolean } | { k: "key"; key: KeyStroke; down: boolean };

const buttons: MouseButton[] = ["left", "right", "middle", "x1", "x2"];
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, Math.round(value)));

/** One record: kind (1 move, 2 button, 3 wheel, 4 key), flags, a 16-bit code and two 32-bit numbers, little-endian.
 * The service checks every field again and stops listening at the first record out of shape. */
export function lockRecord(event: LockEvent): Uint8Array {
  const bytes = new Uint8Array(lockRecordSize);
  const view = new DataView(bytes.buffer);
  if (event.k === "move") {
    view.setUint8(0, 1);
    view.setInt32(4, clamp(event.nx, 0, 65535), true);
    view.setInt32(8, clamp(event.ny, 0, 65535), true);
  } else if (event.k === "button") {
    view.setUint8(0, 2);
    view.setUint8(1, event.down ? 1 : 0);
    view.setUint16(2, Math.max(0, buttons.indexOf(event.button)), true);
  } else if (event.k === "wheel") {
    view.setUint8(0, 3);
    view.setUint8(1, event.horizontal ? 1 : 0);
    view.setInt32(4, clamp(event.delta, -12000, 12000), true);
  } else {
    view.setUint8(0, 4);
    view.setUint8(1, (event.down ? 1 : 0) | (event.key.extended ? 2 : 0));
    view.setUint16(2, clamp(event.key.vk, 1, 254), true);
    view.setInt32(4, clamp(event.key.scan, 0, 0x1ff), true);
  }
  return bytes;
}
