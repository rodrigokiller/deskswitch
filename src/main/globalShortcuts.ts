export interface ShortcutSystem {
  register(accelerator: string, activate: () => void): boolean;
  unregister(accelerator: string): void;
}
export interface WantedShortcut {
  /** "app:quick", "profile:<id>"… */
  id: string;
  accelerator: string;
  run(): void;
}

// Every global shortcut of the app in one place: app actions and profiles. The first one asking for a combination
// keeps it; a later one, or one Windows refuses (another app holds it), is reported back. While the owner records a
// new combination every shortcut steps aside, so the keys reach the page; the pause ends by itself after a while.
// close() releases everything and tolerates repeated calls.
export class GlobalShortcuts {
  private readonly held = new Map<string, string>();
  private wanted: WantedShortcut[] = [];
  private refused: string[] = [];
  private paused = false;
  private pauseTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(private readonly system: ShortcutSystem) {}

  /** Registers what changed and returns the ids left without their combination. */
  update(wanted: WantedShortcut[]): string[] {
    this.wanted = wanted;
    this.apply();
    return [...this.refused];
  }
  refusedIds() {
    return [...this.refused];
  }

  pause(paused: boolean, maxMs = 20_000) {
    if (this.pauseTimer) clearTimeout(this.pauseTimer);
    this.pauseTimer = paused ? setTimeout(() => this.pause(false), maxMs) : null;
    this.paused = paused;
    this.apply();
  }

  close() {
    if (this.pauseTimer) clearTimeout(this.pauseTimer);
    this.pauseTimer = null;
    this.closed = true;
    for (const accelerator of this.held.keys()) this.system.unregister(accelerator);
    this.held.clear();
  }

  private apply() {
    const requested = new Map<string, WantedShortcut>();
    const refused: string[] = [];
    for (const item of this.wanted) {
      if (requested.has(item.accelerator)) refused.push(item.id);
      else requested.set(item.accelerator, item);
    }
    const active = this.closed || this.paused ? new Map<string, WantedShortcut>() : requested;
    for (const [accelerator, id] of this.held) {
      if (active.get(accelerator)?.id === id) continue;
      this.system.unregister(accelerator);
      this.held.delete(accelerator);
    }
    for (const [accelerator, item] of active) {
      if (this.held.has(accelerator)) continue;
      const accepted = this.system.register(accelerator, () => {
        if (this.held.get(accelerator) === item.id) this.wanted.find((wanted) => wanted.id === item.id && wanted.accelerator === accelerator)?.run();
      });
      if (accepted) this.held.set(accelerator, item.id);
      else refused.push(item.id);
    }
    // A paused registry keeps reporting what it last knew; closed means nothing is held.
    if (!this.paused) this.refused = this.closed ? this.wanted.map((item) => item.id) : refused;
  }
}
