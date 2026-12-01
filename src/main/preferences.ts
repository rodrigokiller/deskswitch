import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Preferences } from "../shared/api";
import { appShortcutActions, normalizeShortcut, type AppShortcutAction, type AppShortcuts } from "../shared/shortcuts";
import { isComebackMode, type ComebackMode } from "../shared/comeback";

export type StoredPreferences = Preferences & { trayHintShown: boolean; firstUseShown: boolean; shortcuts: AppShortcuts };
const flags = ["closeToTray", "minimizeToTray", "openAtLogin", "trayHintShown", "firstUseShown"] as const;
type Flag = (typeof flags)[number];

// App behavior in preferences.json. A missing file means defaults; an unreadable one keeps the defaults for this run
// and is never overwritten by them (only a change the owner makes writes the file, through a temporary file).
export class PreferenceStore {
  private value: StoredPreferences;
  private pending: Promise<unknown> = Promise.resolve();
  /** Actions whose combination came from the file or from a change the owner made, not from the defaults. */
  private readonly chosen = new Set<AppShortcutAction>();
  private readonly file: string;

  constructor(folder: string, defaults: StoredPreferences) {
    this.file = join(folder, "preferences.json");
    this.value = { ...defaults, shortcuts: { ...defaults.shortcuts } };
  }

  async load() {
    try {
      const parsed: unknown = JSON.parse(await readFile(this.file, "utf8"));
      if (!parsed || typeof parsed !== "object") throw new Error("Invalid preferences");
      const read = parsed as Record<string, unknown>;
      for (const flag of flags) if (typeof read[flag] === "boolean") this.value[flag] = read[flag];
      if (isComebackMode(read.comeback)) this.value.comeback = read.comeback;
      // 0.17 kept only an on/off switch for the quick panel shortcut.
      if (read.quickShortcut === false) this.value.shortcuts.quick = null;
      const shortcuts = read.shortcuts as Record<string, unknown> | undefined;
      if (shortcuts && typeof shortcuts === "object")
        for (const action of appShortcutActions) {
          if (!(action in shortcuts)) continue;
          this.value.shortcuts[action] = shortcuts[action] === null ? null : normalizeShortcut(shortcuts[action]);
          this.chosen.add(action);
        }
    } catch {}
    return this.get();
  }

  get(): StoredPreferences {
    return { ...this.value, shortcuts: { ...this.value.shortcuts } };
  }

  set(flag: Flag, value: boolean) {
    if (!flags.includes(flag) || typeof value !== "boolean") return Promise.reject(new Error("Invalid preference"));
    return this.write({ ...this.value, [flag]: value });
  }
  setComeback(mode: ComebackMode) {
    if (!isComebackMode(mode)) return Promise.reject(new Error("Invalid preference"));
    return this.write({ ...this.value, comeback: mode });
  }
  setShortcuts(shortcuts: AppShortcuts) {
    for (const action of appShortcutActions) this.chosen.add(action);
    return this.write({ ...this.value, shortcuts: { ...shortcuts } });
  }
  /** The file names this action's combination: it is not just the default of a newer version. */
  shortcutChosen(action: AppShortcutAction) {
    return this.chosen.has(action);
  }

  private write(next: StoredPreferences) {
    const job = this.pending.then(async () => {
      this.value = next;
      const temporary = `${this.file}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, JSON.stringify(this.value), "utf8");
        await rename(temporary, this.file);
      } finally {
        await rm(temporary, { force: true });
      }
      return this.get();
    });
    this.pending = job.catch(() => {});
    return job;
  }
}
