// Following a button USB switch. Such a switch moves keyboard and mouse from one computer to the other with no way
// to be told or asked anything: this computer only sees one of its USB devices arrive or leave, and may apply a profile
// then, so the screens go along. Nothing is commanded, and a device is known by its vendor and product only.

/** A USB device as this computer lists it: `VID_3434&PID_0281` and the name it gives itself. */
export interface UsbDevice {
  key: string;
  name: string;
}
export interface UsbSettings {
  enabled: boolean;
  /** The device that goes with the switch. */
  device: UsbDevice | null;
  /** The profile applied when it arrives at this computer, and when it leaves; null does nothing. */
  arrive: string | null;
  leave: string | null;
}
export const defaultUsb: UsbSettings = { enabled: false, device: null, arrive: null, leave: null };
export interface UsbView {
  settings: UsbSettings;
  /** This computer can list its USB devices. */
  available: boolean;
  /** The followed device is plugged into this computer; null until looked at, or with nothing to follow. */
  present: boolean | null;
  /** When it last arrived or left for good, if seen. */
  since: number | null;
  /** A DeskHop board answers on this computer's USB. */
  deskhop: boolean;
  /** The last arrival or departure acted on: the profile's name when one was set, and whether it could be started. */
  last: { at: number; way: "arrived" | "left"; profile: string | null; ran: boolean } | null;
}
export const emptyUsbView: UsbView = { settings: defaultUsb, available: false, present: null, since: null, deskhop: false, last: null };

/** The board of the DeskHop project, as it names itself on USB in normal use. */
export const deskhopKey = "VID_1209&PID_C000";

const keyPattern = /^VID_[0-9A-F]{4}&PID_[0-9A-F]{4}$/;
/** Vendor and product of a USB device instance (`USB\VID_046D&PID_C52B&MI_00\…`); null for hubs and the like. */
export function usbKey(instance: string): string | null {
  const match = /^USB\\(VID_[0-9A-F]{4}&PID_[0-9A-F]{4})(?:[&\\]|$)/i.exec(instance);
  return match ? match[1]!.toUpperCase() : null;
}
function device(value: unknown): UsbDevice | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (typeof item.key !== "string" || !keyPattern.test(item.key)) return null;
  if (typeof item.name !== "string" || item.name.length > 128 || /[\u0000-\u001f\u007f-\u009f]/u.test(item.name)) return null;
  return { key: item.key, name: item.name.trim() };
}
const profileId = (value: unknown): value is string | null => value === null || (typeof value === "string" && value.length > 0 && value.length <= 64);
export function usbSettings(value: unknown): UsbSettings | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (typeof item.enabled !== "boolean" || !profileId(item.arrive) || !profileId(item.leave)) return null;
  const chosen = item.device === null ? null : device(item.device);
  if (item.device !== null && !chosen) return null;
  // Nothing to follow, nothing followed.
  return { enabled: item.enabled && !!chosen, device: chosen, arrive: item.arrive, leave: item.leave };
}
/** Devices by vendor and product, once each, named by the first instance that has a name. */
export function usbDevices(instances: { id: string; name: string }[]): UsbDevice[] {
  const found = new Map<string, string>();
  for (const item of instances) {
    const key = usbKey(item.id);
    if (key && !found.get(key)) found.set(key, item.name.trim());
  }
  return [...found].map(([key, name]) => ({ key, name })).sort((a, b) => (a.name || a.key).localeCompare(b.name || b.key));
}

/** The notice by the clock once a profile the switch asked for has ended: where keyboard and mouse are now, and how
 * the profile went. `busy` is a window that never got to start it. */
export function usbNotice(
  text: Record<"usbHere" | "usbAway" | "usbNoticeDone" | "usbNoticePartial" | "usbNoticeBusy", string>,
  way: "arrived" | "left",
  outcome: { name: string; confirmed: number; total: number; busy?: boolean },
): { title: string; body: string } {
  const line = outcome.busy ? text.usbNoticeBusy : outcome.confirmed === outcome.total ? text.usbNoticeDone : text.usbNoticePartial;
  return {
    title: way === "arrived" ? text.usbHere : text.usbAway,
    body: line.replaceAll("{name}", outcome.name).replaceAll("{confirmed}", String(outcome.confirmed)).replaceAll("{total}", String(outcome.total)),
  };
}

/** What the follower holds of the device: where it is taken to be, a change still waiting to hold, and until when
 * changes are only noted (the app just started, the computer just woke: USB devices come and go by themselves then). */
export interface Presence {
  known: boolean | null;
  pending: { value: boolean; since: number } | null;
  quietUntil: number;
}
export const noPresence: Presence = { known: null, pending: null, quietUntil: 0 };
/** One look at the device. A change counts once it has held for `settleMs`; the first look and a quiet spell only take note. */
export function observe(state: Presence, seen: boolean, now: number, settleMs: number): { state: Presence; change: "arrived" | "left" | null } {
  if (state.known === null || now < state.quietUntil) return { state: { ...state, known: seen, pending: null }, change: null };
  if (seen === state.known) return { state: state.pending ? { ...state, pending: null } : state, change: null };
  if (!state.pending || state.pending.value !== seen) return { state: { ...state, pending: { value: seen, since: now } }, change: null };
  if (now - state.pending.since < settleMs) return { state, change: null };
  return { state: { ...state, known: seen, pending: null }, change: seen ? "arrived" : "left" };
}
