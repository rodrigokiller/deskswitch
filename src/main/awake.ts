import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { awakeSettings, decide, defaultAwake, emptyAwakeView, liveManual, summary, type AwakeManual, type AwakeSettings, type AwakeView, type PowerFacts } from "../shared/awake";

export interface AwakeSystem {
  /** Holds a power request (with the screen, or the computer only) until the returned function is called. */
  hold(display: boolean): () => void;
  power(): PowerFacts;
  running(): Promise<string[]>;
}
export interface AwakeHooks {
  /** A monitor shows the computer with this name now; null when no monitor has a confirmed input. */
  onScreen(computer: string): Promise<boolean | null>;
  computers(): Promise<string[]>;
  /** This computer's own name, used for "on screen" when no other name was chosen. */
  thisName(): string | null;
  /** Read the current input of each monitor again (only while "on screen" is on). */
  readInputs(): Promise<void>;
  publish(view: AwakeView): void;
}

const checkMs = 15_000;
const inputsMs = 60_000;

// DeskSwitch Awake on this computer: settings in awake.json, one power request held while the rules say so. A file
// that cannot be read keeps the defaults for this run and is never overwritten by them. close() releases the request
// and every timer, and tolerates repeated calls.
export class AwakeService {
  private settings: AwakeSettings = defaultAwake;
  private view_: AwakeView = emptyAwakeView;
  private release: (() => void) | null = null;
  private heldDisplay: boolean | null = null;
  private readonly timers: ReturnType<typeof setInterval>[] = [];
  private endTimer: ReturnType<typeof setTimeout> | null = null;
  private saving: Promise<unknown> = Promise.resolve();
  private checking: Promise<void> | null = null;
  private again: Promise<void> | null = null;
  private closed = false;
  private readonly file: string;

  constructor(
    folder: string,
    private readonly system: AwakeSystem,
    private readonly hooks: AwakeHooks,
  ) {
    this.file = join(folder, "awake.json");
  }

  async start() {
    try {
      this.settings = awakeSettings(JSON.parse(await readFile(this.file, "utf8"))) ?? defaultAwake;
    } catch {}
    if (this.closed) return;
    this.timers.push(
      setInterval(() => void this.check(), checkMs),
      setInterval(() => {
        if (this.settings.whileOnScreen) void this.hooks.readInputs().then(() => this.check());
      }, inputsMs),
    );
    await this.check();
  }

  view() {
    return this.view_;
  }
  summary() {
    return summary(this.settings, this.view_.state, Date.now());
  }

  setManual(manual: AwakeManual) {
    return this.change({ ...this.settings, manual });
  }
  /** Everything but the manual mode, as the settings page sends it. */
  update(patch: unknown) {
    const next = awakeSettings({ ...this.settings, ...(patch && typeof patch === "object" ? patch : {}), manual: this.settings.manual });
    if (!next) return Promise.reject(new Error("Invalid awake settings"));
    return this.change(next);
  }

  /** Something the rules watch may have changed (a monitor input, an association): look again now. */
  check(): Promise<void> {
    if (this.closed) return Promise.resolve();
    // One pass at a time; a request during a pass gets one more pass after it, so a change never waits for the
    // next tick.
    if (this.checking)
      return (this.again ??= this.checking.then(() => {
        this.again = null;
        return this.check();
      }));
    this.checking = this.evaluate().finally(() => {
      this.checking = null;
    });
    return this.checking;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    for (const timer of this.timers) clearInterval(timer);
    this.timers.length = 0;
    if (this.endTimer) clearTimeout(this.endTimer);
    this.endTimer = null;
    this.hold(null);
  }

  private async change(next: AwakeSettings) {
    await this.persist(next);
    await this.check();
    return this.view_;
  }

  private persist(next: AwakeSettings) {
    this.settings = next;
    const job = this.saving.then(async () => {
      const temporary = `${this.file}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, JSON.stringify(next), "utf8");
        await rename(temporary, this.file);
      } finally {
        await rm(temporary, { force: true });
      }
    });
    this.saving = job.catch(() => {});
    return job;
  }

  private async evaluate() {
    if (this.closed) return;
    const now = Date.now();
    // A timed session that ran out is off, and stays off after a restart.
    if (liveManual(this.settings.manual, now) !== this.settings.manual) void this.persist({ ...this.settings, manual: { mode: "off" } }).catch(() => {});
    const { whilePrograms, programs, whileOnScreen } = this.settings;
    const screenComputer = this.settings.screenComputer ?? this.hooks.thisName();
    const [running, onScreen, computers] = await Promise.all([
      whilePrograms && programs.length ? this.system.running().catch(() => []) : Promise.resolve([]),
      whileOnScreen && screenComputer ? this.hooks.onScreen(screenComputer).catch(() => null) : Promise.resolve(null),
      this.hooks.computers().catch(() => []),
    ]);
    if (this.closed) return;
    const power = this.system.power();
    const state = decide(this.settings, { now, running, onScreen, power });
    this.hold(state.active ? state.display : null);
    if (this.endTimer) clearTimeout(this.endTimer);
    this.endTimer = state.until !== null ? setTimeout(() => void this.check(), Math.max(0, state.until - Date.now()) + 50) : null;
    const view: AwakeView = { settings: this.settings, state, power, computers };
    const changed = JSON.stringify(view) !== JSON.stringify(this.view_);
    this.view_ = view;
    if (changed) this.hooks.publish(view);
  }

  private hold(display: boolean | null) {
    if (display === this.heldDisplay) return;
    this.release?.();
    this.release = display === null ? null : this.system.hold(display);
    this.heldDisplay = display;
  }
}
