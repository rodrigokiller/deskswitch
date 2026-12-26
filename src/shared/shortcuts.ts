// Global shortcuts as Electron accelerators ("Ctrl+Alt+Shift+0"). A combination needs Ctrl, Alt or the Windows key,
// so it never takes over plain typing; F13 to F24 may stand alone, since no keyboard types with them.

export const appShortcutActions = ["quick", "open", "awake", "home", "input", "coffee"] as const;
export type AppShortcutAction = (typeof appShortcutActions)[number];
export type AppShortcuts = Record<AppShortcutAction, string | null>;
// Bringing the screens home works blind, when no screen shows this computer: it comes with a combination ready. So
// do the keyboard-and-mouse-only return (Input), the neighbour of Home, and Coffee break ("Hora do Café"), which
// hides everything about Keep awake and is the only way to show it again.
export const defaultAppShortcuts: AppShortcuts = { quick: "Ctrl+Alt+Shift+0", open: null, awake: null, home: "Ctrl+Alt+Shift+Home", input: "Ctrl+Alt+Shift+End", coffee: "Ctrl+Alt+Shift+C" };

/** Default combinations the owner never chose that a profile already uses: the profile keeps it, the action goes
 * without (a new action must not take a combination away from a profile saved before it existed). */
export function yieldedDefaults(own: AppShortcuts, chosen: (action: AppShortcutAction) => boolean, profileShortcuts: (string | undefined)[]): AppShortcutAction[] {
  return appShortcutActions.filter((action) => !chosen(action) && own[action] !== null && profileShortcuts.includes(own[action]!));
}

const modifierOrder = ["Ctrl", "Alt", "Shift", "Super"] as const;
type Modifier = (typeof modifierOrder)[number];
const namedKeys = ["Space", "Up", "Down", "Left", "Right", "Home", "End", "PageUp", "PageDown", "Insert", "Delete", "Tab", "Backspace"];
const aliases: Record<string, Modifier> = {
  ctrl: "Ctrl",
  control: "Ctrl",
  commandorcontrol: "Ctrl",
  cmdorctrl: "Ctrl",
  alt: "Alt",
  option: "Alt",
  shift: "Shift",
  super: "Super",
  meta: "Super",
  win: "Super",
  cmd: "Super",
  command: "Super",
};

function keyName(raw: string): string | null {
  if (/^[a-z0-9]$/i.test(raw)) return raw.toUpperCase();
  const fn = /^f([1-9]|1[0-9]|2[0-4])$/i.exec(raw);
  if (fn) return `F${fn[1]}`;
  const pad = /^num([0-9])$/i.exec(raw);
  if (pad) return `num${pad[1]}`;
  return namedKeys.find((name) => name.toLowerCase() === raw.toLowerCase()) ?? null;
}

/** The accelerator in the one spelling the app stores and compares, or null when it is not an allowed combination. */
export function normalizeShortcut(value: unknown): string | null {
  if (typeof value !== "string" || !value || value.length > 64) return null;
  const parts = value.split("+").map((part) => part.trim());
  if (parts.some((part) => !part)) return null;
  const modifiers = new Set<Modifier>();
  let key: string | null = null;
  for (const part of parts) {
    const modifier = aliases[part.toLowerCase()];
    if (modifier) {
      if (modifiers.has(modifier)) return null;
      modifiers.add(modifier);
      continue;
    }
    if (key) return null;
    key = keyName(part);
    if (!key) return null;
  }
  if (!key) return null;
  const alone = /^F(1[3-9]|2[0-4])$/.test(key);
  if (!alone && !modifiers.has("Ctrl") && !modifiers.has("Alt") && !modifiers.has("Super")) return null;
  return [...modifierOrder.filter((modifier) => modifiers.has(modifier)), key].join("+");
}

/** A key press as the recorder sees it; null until the press makes an allowed combination (a lone modifier does not). */
export function shortcutFromKeys(press: { code: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }): string | null {
  const code = press.code;
  const key =
    /^Key([A-Z])$/.exec(code)?.[1] ??
    /^Digit([0-9])$/.exec(code)?.[1] ??
    /^Numpad([0-9])$/.exec(code)?.[1]?.replace(/^/, "num") ??
    /^(F[0-9]{1,2})$/.exec(code)?.[1] ??
    { ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right" }[code] ??
    (namedKeys.includes(code) ? code : null);
  if (!key) return null;
  const modifiers = [press.ctrlKey && "Ctrl", press.altKey && "Alt", press.shiftKey && "Shift", press.metaKey && "Super"].filter(Boolean);
  return normalizeShortcut([...modifiers, key].join("+"));
}

/** Keycaps to show: the Windows key reads as Win. */
export function shortcutKeys(accelerator: string): string[] {
  return accelerator.split("+").map((part) => (part === "Super" ? "Win" : part.startsWith("num") ? `Num ${part.slice(3)}` : part));
}

const plain = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Whether a shortcut answers a search: every word typed is in its name or begins one of its keys ("cafe", "ctrl+alt",
 * "win home"). A single character is a key by itself ("c", "0") or a whole word of the name (the "o" of a name typed in
 * full), never a letter somewhere inside a word. */
export function shortcutMatches(label: string, accelerator: string | null, query: string) {
  const words = plain(query)
    .split(/[\s+]+/)
    .filter(Boolean);
  if (!words.length) return true;
  const name = plain(label),
    keys = accelerator ? shortcutKeys(accelerator).flatMap((key) => plain(key).split(" ")) : [];
  return words.every((word) => (word.length > 1 ? name.includes(word) || keys.some((key) => key.startsWith(word)) : keys.includes(word) || name.split(/\s+/).includes(word)));
}

/** Older profiles kept only a digit for Ctrl+Alt+Shift+1 to 9. */
export function legacyProfileShortcut(value: unknown): string | null {
  if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 9) return `Ctrl+Alt+Shift+${value}`;
  return normalizeShortcut(value);
}
