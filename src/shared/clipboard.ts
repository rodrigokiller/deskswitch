// DeskSwitch Clipboard: what one paired computer copies, the other can paste. Pure rules: settings, the formats that
// travel and how they are packed, the messages over Sync, and how a copy split in parts is put back together.

export type ClipboardMode = "off" | "receive" | "both";
export interface ClipboardSettings {
  mode: ClipboardMode;
}
export const defaultClipboard: ClipboardSettings = { mode: "off" };
const modes: readonly ClipboardMode[] = ["off", "receive", "both"];

export function clipboardSettings(value: unknown): ClipboardSettings | null {
  if (!value || typeof value !== "object") return null;
  const mode = (value as Record<string, unknown>).mode;
  return modes.includes(mode as ClipboardMode) ? { mode: mode as ClipboardMode } : null;
}

/** Plain text, formatted text (HTML and RTF) and pictures (PNG and the Windows bitmap). Files stay where they are. */
export const clipFormats = ["text", "html", "rtf", "png", "dib"] as const;
export type ClipFormat = (typeof clipFormats)[number];
export type ClipKind = "text" | "image";
export const kindOf = (format: ClipFormat): ClipKind => (format === "png" || format === "dib" ? "image" : "text");
export interface ClipItem {
  format: ClipFormat;
  data: Uint8Array;
}
export function clipKinds(items: ClipItem[]): ClipKind[] {
  return [...new Set(items.map((item) => kindOf(item.format)))];
}

export const clipLimits = {
  /** Everything read from the clipboard, before packing. */
  raw: 64 * 1024 * 1024,
  /** What goes over the network, compressed. */
  wire: 24 * 1024 * 1024,
  /** One message: base64 of a part stays well under the Sync frame limit. */
  part: 192 * 1024,
} as const;

export type ClipMessage =
  /** A copy begins: its compressed size, how many parts follow and what it holds. */
  | { t: "clip-start"; id: string; size: number; parts: number; kinds: ClipKind[] }
  | { t: "clip-part"; id: string; n: number; data: string }
  /** The receiver put the copy on its clipboard, or could not. */
  | { t: "clip-done"; id: string; ok: boolean };

export const partCount = (size: number) => Math.ceil(size / clipLimits.part);
const validId = (value: unknown): value is string => typeof value === "string" && /^[\w-]{1,64}$/.test(value);

export function clipMessage(value: unknown): ClipMessage | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (!validId(item.id)) return null;
  if (item.t === "clip-start") {
    const { size, parts, kinds } = item;
    if (typeof size !== "number" || !Number.isInteger(size) || size < 1 || size > clipLimits.wire || parts !== partCount(size)) return null;
    if (!Array.isArray(kinds) || !kinds.length || kinds.length > 2 || !kinds.every((kind) => kind === "text" || kind === "image")) return null;
    return { t: "clip-start", id: item.id, size, parts, kinds: [...new Set(kinds as ClipKind[])] };
  }
  if (item.t === "clip-part") {
    const { n, data } = item;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || typeof data !== "string" || !data.length || data.length > Math.ceil(clipLimits.part / 3) * 4) return null;
    return { t: "clip-part", id: item.id, n, data };
  }
  if (item.t === "clip-done" && typeof item.ok === "boolean") return { t: "clip-done", id: item.id, ok: item.ok };
  return null;
}

export type ClipSkip = "private" | "large" | "files";
export interface ClipboardView {
  settings: ClipboardSettings;
  /** The last copy that went out or came in. A sent copy is confirmed only when the other computer says it took it. */
  last: { role: "sent" | "received"; name: string; kinds: ClipKind[]; bytes: number; at: number; confirmed: boolean; failed: boolean } | null;
  /** The last copy that stayed here, and why. */
  skipped: { reason: ClipSkip; at: number } | null;
  /** The clipboard process stopped or Windows refused the clipboard. */
  problem: "clipboard" | null;
}
export const emptyClipboardView: ClipboardView = { settings: defaultClipboard, last: null, skipped: null, problem: null };
