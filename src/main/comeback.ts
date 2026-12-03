import { comebackChanges, homeInputs, idleComeback, presenceAway, presenceStep, present, type ComebackChange, type ComebackMode, type ComebackView, type LeftScreen } from "../shared/comeback";
import type { SwitchStatus } from "../shared/inputSwitch";

export interface ComebackSystem {
  /** Seconds since anything touched this computer (keyboard, mouse). */
  idleSeconds(): number;
  /** Lock and sleep call away(); unlock and wake call back(). Returns the function that stops listening. */
  watch(away: () => void, back: () => void): () => void;
}
export interface ComebackHooks {
  mode(): ComebackMode;
  /** Listed monitors with their last confirmed input, read from memory. */
  known(): { id: string; name: string; physical?: string; input: number | null }[];
  /** The monitor's current input read now, or null when it does not answer. */
  read(id: string): Promise<number | null>;
  /** Someone asked for a switch on this monitor after that moment: here, or a paired computer on its own cable. */
  asked(screen: LeftScreen, since: number): boolean;
  /** For each monitor, the input named after this computer, when one is. */
  home(): Promise<ReadonlyMap<string, number>>;
  switch(id: string, name: string, input: number): Promise<SwitchStatus>;
  /** A switch is under way: reading now would only wait for it. */
  busy(): boolean;
  publish(view: ComebackView): void;
  /** Tells the owner what changed or what came back (a notice that a click can answer). */
  notify(view: ComebackView): void;
}
export interface ComebackTiming {
  tickMs: number;
  /** Monitors wake slowly: the first look waits this long. */
  settleMs: number;
  retryMs: number;
  attempts: number;
}
const timing: ComebackTiming = { tickMs: 5000, settleMs: 4000, retryMs: 3000, attempts: 3 };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Watches for the owner leaving and coming back. Leaving notes each monitor's input (read then, while the screens are
// still on); coming back reads them again and, by the owner's choice, says what changed or switches it back. One
// check or restore at a time. close() stops the timer and the system listeners and tolerates repeated calls.
export class ComebackService {
  private presence = present;
  private left: LeftScreen[] = [];
  private leftAt = 0;
  private view_: ComebackView;
  private timer: ReturnType<typeof setInterval> | null = null;
  private unwatch: (() => void) | null = null;
  private job: Promise<unknown> = Promise.resolve();
  private closed = false;

  constructor(
    private readonly system: ComebackSystem,
    private readonly hooks: ComebackHooks,
    private readonly time: ComebackTiming = timing,
  ) {
    this.view_ = idleComeback(hooks.mode());
  }

  start() {
    if (this.closed || this.timer) return;
    this.timer = setInterval(() => this.tick(), this.time.tickMs);
    this.unwatch = this.system.watch(
      () => this.away(),
      () => this.tick(),
    );
  }

  view() {
    return { ...this.view_, mode: this.hooks.mode() };
  }

  /** The mode changed: off forgets what was found. */
  modeChanged() {
    if (this.hooks.mode() === "off") this.set(idleComeback("off"));
    else this.hooks.publish(this.view());
  }

  tick() {
    if (this.closed) return;
    const { state, event } = presenceStep(this.presence, this.system.idleSeconds());
    this.presence = state;
    if (event === "left") this.queue(() => this.noteLeft(true));
    if (event === "back") this.queue(() => this.check());
  }

  /** Switch back what was found, from the notice, the tray or the window. */
  restore() {
    return this.queue(() => this.restoreFound());
  }

  /** Bring every screen to this computer: the input named after it, or else the one it showed when the owner left. */
  bringHome() {
    return this.queue(async () => {
      const named = await this.hooks.home().catch(() => new Map<string, number>());
      const targets = homeInputs(this.hooks.known(), (id) => named.get(id) ?? null, this.left);
      if (this.closed) return;
      // Every monitor read at once, then every one that is elsewhere switched at once.
      const now = await Promise.all(targets.map((target) => this.hooks.read(target.id).catch(() => null)));
      if (this.closed) return;
      const changes: ComebackChange[] = targets.flatMap((target, index) => (now[index] === target.input ? [] : [{ id: target.id, name: target.name, from: target.input, to: now[index] ?? null }]));
      await this.switchBack(changes, true);
    });
  }

  dismiss() {
    this.set(idleComeback(this.hooks.mode()));
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.unwatch?.();
    this.unwatch = null;
  }

  private away() {
    if (this.closed) return;
    const { state, event } = presenceAway(this.presence);
    this.presence = state;
    // Asleep, nothing answers: what the app last confirmed is what the owner left.
    if (event === "left") this.queue(() => this.noteLeft(false));
  }

  private queue<T>(work: () => Promise<T>) {
    const next = this.job.then(work, work);
    this.job = next.catch(() => {});
    return next;
  }

  private async noteLeft(read: boolean) {
    if (this.hooks.mode() === "off") return;
    this.leftAt = Date.now() - Math.min(this.system.idleSeconds(), 3600) * 1000;
    const screens: LeftScreen[] = [];
    for (const item of this.hooks.known()) {
      if (this.closed) return;
      const input = read && !this.hooks.busy() ? ((await this.hooks.read(item.id).catch(() => null)) ?? item.input) : item.input;
      if (input !== null) screens.push({ id: item.id, name: item.name, ...(item.physical ? { physical: item.physical } : {}), input });
    }
    this.left = screens;
  }

  private async check() {
    if (this.hooks.mode() === "off" || !this.left.length) return;
    await sleep(this.time.settleMs);
    const current = new Map<string, number | null>();
    for (let attempt = 0; attempt < this.time.attempts && !this.closed; attempt++) {
      if (attempt) await sleep(this.time.retryMs);
      const missing = this.left.filter((screen) => !current.get(screen.id));
      const read = await Promise.all(missing.map((screen) => this.hooks.read(screen.id).catch(() => null)));
      missing.forEach((screen, index) => current.set(screen.id, read[index] ?? null));
      if (this.left.every((screen) => current.get(screen.id) !== null)) break;
    }
    if (this.closed) return;
    const changes = comebackChanges(this.left, current, (screen) => this.hooks.asked(screen, this.leftAt));
    if (!changes.length) return this.set(idleComeback(this.hooks.mode()));
    const found: ComebackView = { mode: this.hooks.mode(), stage: "found", changes, at: Date.now() };
    if (found.mode === "restore") return this.switchBack(changes, false);
    this.set(found);
    this.hooks.notify(found);
  }

  private async restoreFound() {
    if (this.view_.stage !== "found") return;
    await this.switchBack(this.view_.changes, false);
  }

  private async switchBack(changes: ComebackChange[], requested: boolean) {
    const base = { mode: this.hooks.mode(), at: Date.now(), ...(requested ? { requested: true as const } : {}) };
    if (this.closed) return;
    this.set({ ...base, stage: "restoring", changes });
    // Every monitor at once: each one answers in its own time and none waits for another.
    const done: ComebackChange[] = await Promise.all(
      changes.map(async (change) => ({ ...change, status: await this.hooks.switch(change.id, change.name, change.from).catch((): SwitchStatus => "deliveryUnknown") })),
    );
    if (this.closed) return;
    const view: ComebackView = { ...base, stage: "done", changes: done };
    this.set(view);
    if (!requested || done.length) this.hooks.notify(view);
  }

  private set(view: ComebackView) {
    this.view_ = view;
    this.hooks.publish(this.view());
  }
}
