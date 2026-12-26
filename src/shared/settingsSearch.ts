// The search of Settings: every option of every page, found by its name, by the names of its choices or by the page
// and block it lives in. Pure rules over the texts of the language in use; the window jumps to what is chosen.

import type { InputMode } from "./input";
import type { Messages } from "./locale";
import type { AppShortcutAction } from "./shortcuts";

export const settingsPages = ["general", "screens", "shortcuts", "awake", "sync", "input", "clipboard"] as const;
export type SettingsPage = (typeof settingsPages)[number];
type Key = keyof Messages;

/** The pages in the order of the list, under the two headings of the column. */
export const pageGroups: { key: "settingsHere" | "settingsBetween"; pages: SettingsPage[] }[] = [
  { key: "settingsHere", pages: ["general", "screens", "shortcuts", "awake"] },
  { key: "settingsBetween", pages: ["sync", "input", "clipboard"] },
];
export const pageTitleKeys: Record<SettingsPage, Key> = {
  general: "settingsGeneral",
  screens: "settingsScreens",
  shortcuts: "shortcutsSection",
  awake: "awakeTitle",
  sync: "sync",
  input: "inputTitle",
  clipboard: "clipTitle",
};
export const shortcutLabelKeys: Record<AppShortcutAction, Key> = {
  quick: "shortcutQuick",
  open: "shortcutOpen",
  awake: "shortcutAwake",
  home: "shortcutHome",
  input: "shortcutInput",
  coffee: "shortcutCoffee",
};

/** What has to be so for an option to be on its page: Keyboard and mouse on, sending too, a paired computer. */
export type Need = "on" | "both" | "peers";
/** Where the window goes when an option is not on its page now: the choice that brings it. */
export const needAnchor = "input-mode";

export interface SettingEntry {
  /** Also the mark the page puts on the option (`data-find`), so the window can show where it is. */
  id: string;
  page: SettingsPage;
  label: Key;
  /** The block of the page it sits in. */
  block?: Key;
  /** The names of its choices and of what it holds: words that find it too. */
  also?: Key[];
  /** Words that find it and are no text of the app. */
  words?: string;
  /** The More options row it waits behind. */
  more?: "input" | "awake";
  /** The page of another way for the keyboard and mouse, which it opens. */
  way?: "usb" | "deskhop";
  /** A global shortcut: it opens the shortcuts list, searched by its name. */
  shortcut?: AppShortcutAction;
  /** Only with the tray icon: without it the window options do not show. */
  tray?: true;
  needs?: Need[];
}

const sides: Key[] = ["inputSideNone", "inputSideLeft", "inputSideRight", "inputSideTop", "inputSideBottom"];
const shortcut = (action: AppShortcutAction): SettingEntry => ({ id: `key-${action}`, page: "shortcuts", label: shortcutLabelKeys[action], shortcut: action });

/** Every option, in the order of the pages. A page is an entry too, with its own name. */
export const settingsIndex: SettingEntry[] = [
  { id: "general", page: "general", label: "settingsGeneral", also: ["appearance"] },
  { id: "theme", page: "general", block: "appearance", label: "theme", also: ["system", "light", "dark"] },
  { id: "language", page: "general", block: "appearance", label: "language", words: "Português English" },
  { id: "close", page: "general", block: "windowSection", label: "closeAction", also: ["closeTray", "closeQuit"], tray: true },
  { id: "minimize", page: "general", block: "windowSection", label: "minimizeAction", also: ["minimizeTaskbar", "minimizeTray"], tray: true },
  { id: "login", page: "general", block: "windowSection", label: "openAtLogin", also: ["openAtLoginOn"], tray: true },

  { id: "screens", page: "screens", label: "settingsScreens", also: ["computerDisplay", "thisComputer"] },
  { id: "show", page: "screens", block: "computerDisplay", label: "computerShow", also: ["computerKeysPort", "computerKeysComputer", "computerShowBoth"] },
  { id: "unnamed", page: "screens", block: "computerDisplay", label: "computerUnnamed", also: ["computerUnnamedShow", "computerUnnamedCollapse"] },
  { id: "computer-name", page: "screens", block: "thisComputer", label: "thisComputerName" },
  { id: "comeback", page: "screens", block: "thisComputer", label: "comeback", also: ["comebackOff", "comebackNotify", "comebackRestore"] },
  { id: "home-now", page: "screens", block: "thisComputer", label: "comebackHomeNow" },

  { id: "shortcuts", page: "shortcuts", label: "shortcutsSection", also: ["shortcutApp", "shortcutProfiles"] },
  shortcut("quick"),
  shortcut("open"),
  shortcut("awake"),
  shortcut("home"),
  shortcut("input"),
  shortcut("coffee"),

  { id: "awake", page: "awake", label: "awakeTitle", also: ["awakeAlways", "awakeUntilLabel", "awakeScope"] },
  { id: "awake-display", page: "awake", more: "awake", label: "awakeDisplay", also: ["awakeDisplayOn", "awakeDisplayOff"] },
  { id: "awake-programs", page: "awake", more: "awake", block: "awakeAuto", label: "awakePrograms" },
  { id: "awake-screen", page: "awake", more: "awake", block: "awakeAuto", label: "awakeScreen" },
  { id: "awake-schedule", page: "awake", more: "awake", block: "awakeAuto", label: "awakeSchedule", also: ["awakeScheduleDays"] },
  { id: "awake-guards", page: "awake", more: "awake", label: "awakeGuards", also: ["awakeOnlyAC", "awakeBatteryFloor"] },
  { id: "coffee", page: "awake", more: "awake", label: "coffeeTitle", also: ["coffeeHide", "coffeeChange"] },

  { id: "sync", page: "sync", label: "sync", also: ["syncPair", "syncPaired", "syncNearby", "syncUnpair"] },

  { id: "input", page: "input", label: "inputTitle", also: ["inputReceive", "inputBoth"] },
  { id: "input-follow", page: "input", more: "input", label: "inputFollow", needs: ["both"] },
  { id: "input-lock", page: "input", more: "input", label: "inputLock", also: ["inputSumLock"], needs: ["on"] },
  { id: "input-where", page: "input", more: "input", label: "inputWhere", also: sides, needs: ["both", "peers"] },
  { id: "usb", page: "input", way: "usb", label: "wayUsb", also: ["usbFollow", "usbDevice", "usbArrive", "usbLeave"] },
  { id: "deskhop", page: "input", way: "deskhop", label: "wayDeskhop" },
  { id: "input-history", page: "input", label: "inputDiaryShow", also: ["inputDiary"] },

  { id: "clipboard", page: "clipboard", label: "clipTitle", also: ["clipReceive", "clipBoth"] },
];

/** What the search has to know of this computer now. */
export interface SettingsFacts {
  /** Coffee break: nothing of Keep awake shows, so nothing of it is found. */
  awakeHidden: boolean;
  tray: boolean;
  inputMode: InputMode;
  /** Paired computers. */
  peers: number;
}
export interface SettingMatch {
  entry: SettingEntry;
  label: string;
  /** Where it lives: the page, then More options or the block; for a page, the heading it is listed under. */
  place: string;
  /** The part of the label the search hit, to show it in full ink. */
  mark: [number, number] | null;
  /** What is missing for it to be on its page now. */
  missing: Need | null;
}

const listed = (entry: SettingEntry, facts: SettingsFacts) => !(facts.awakeHidden && (entry.page === "awake" || entry.shortcut === "awake")) && !(entry.tray && !facts.tray);
const met: Record<Need, (facts: SettingsFacts) => boolean> = {
  on: (facts) => facts.inputMode !== "off",
  both: (facts) => facts.inputMode === "both",
  peers: (facts) => facts.peers > 0,
};
const isPage = (entry: SettingEntry) => entry.id === entry.page;

/** Where an option lives, in the words of the window. */
export function placeOf(entry: SettingEntry, text: Messages): string {
  if (isPage(entry)) return text[pageGroups.find((group) => group.pages.includes(entry.page))!.key];
  const page = text[pageTitleKeys[entry.page]];
  return entry.more ? `${page} · ${text.moreOptions}` : entry.block ? `${page} · ${text[entry.block]}` : page;
}

/** Lower case and without accents, with the place each character came from. */
function plain(value: string): { text: string; at: number[] } {
  let text = "";
  const at: number[] = [];
  for (let index = 0; index < value.length; index++)
    for (const letter of value[index]!.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()) {
      text += letter;
      at.push(index);
    }
  return { text, at };
}
const wordsOf = (value: string) => value.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** The options that answer what was typed, best first. Every word typed has to be found: at the start of a word of
 * the name, inside the name, or at the start of a word of the page, the block or a choice. Words of one or two letters
 * ("de", "o") are left out when a longer one was typed; alone, they only count as the start of a word of the name. */
export function searchSettings(query: string, text: Messages, facts: SettingsFacts, limit = 12): SettingMatch[] {
  const typed = wordsOf(plain(query).text);
  const long = typed.filter((word) => word.length > 2);
  const words = long.length ? long : typed;
  if (!words.length) return [];
  const found: { match: SettingMatch; score: number; order: number }[] = [];
  settingsIndex.forEach((entry, order) => {
    if (!listed(entry, facts)) return;
    const label = text[entry.label];
    const flat = plain(label);
    const nameWords = wordsOf(flat.text);
    const around = wordsOf(plain([text[pageTitleKeys[entry.page]], entry.block ? text[entry.block] : "", ...(entry.also ?? []).map((key) => text[key]), entry.words ?? ""].join(" ")).text);
    let score = 0;
    for (const word of words) {
      if (nameWords.some((item) => item.startsWith(word))) continue;
      if (word.length > 2 && flat.text.includes(word)) score += 1;
      else if (word.length > 2 && around.some((item) => item.startsWith(word))) score += 2;
      else return;
    }
    // The name itself, typed from its start, comes before everything.
    if (flat.text.startsWith(words.join(" "))) score = -1;
    const hit = words.map((word) => ({ word, at: flat.text.search(new RegExp(`(?<![\\p{L}\\p{N}])${word}`, "u")) })).find((item) => item.at >= 0);
    const inside = hit ?? words.map((word) => ({ word, at: flat.text.indexOf(word) })).find((item) => item.at >= 0);
    const mark: [number, number] | null = inside ? [flat.at[inside.at]!, flat.at[inside.at + inside.word.length - 1]! + 1] : null;
    found.push({ match: { entry, label, place: placeOf(entry, text), mark, missing: entry.needs?.find((need) => !met[need](facts)) ?? null }, score, order });
  });
  return found
    .sort((a, b) => a.score - b.score || a.order - b.order)
    .slice(0, limit)
    .map((item) => item.match);
}
