import { lockFileGone, lockServiceVersion, lockServiceView, type LockEvent, type LockServiceState, type LockServiceView } from "../shared/lockService";
import type { KeyStroke, MouseButton, Point } from "../shared/input";
import type { InjectSystem } from "./input";

/** A line to the service's helper, which exists only while this computer is locked. */
export interface LockLink {
  send(event: LockEvent): boolean;
  close(): void;
  onClose(callback: () => void): void;
}
/** Windows' side of the lock screen service (the real one in native/lockService, a stand-in in tests). */
export interface LockSystem {
  /** This build can install the service. */
  available: boolean;
  status(): { state: LockServiceState; version: string | null };
  /** Asks an administrator to install the service, or to replace an older one. A number is the Windows error the
   * service's program ended with: it undid what it had done. */
  install(): Promise<LockAnswer>;
  /** Asks the service to remove itself: no administrator needed. */
  askRemoval(): void;
  /** Removal by an administrator, for a service that did not answer. */
  uninstall(): Promise<LockAnswer>;
  connect(): Promise<LockLink | null>;
}
export type LockAnswer = "ok" | "declined" | "failed" | number;
const defaultPace = { pollMs: 500, installMs: 30_000, removalMs: 10_000, uninstallMs: 30_000, connectMs: 400, connectTries: 40, needMs: 1_000 };

// The lock screen service as the app sees it: whether it is installed and running, installing and removing it on the
// owner's word, and the line to its helper while this computer is locked. The option has no setting of its own: on
// means the service is installed, off means it is not, so the page can never disagree with Windows.
export class LockService {
  private busy: LockServiceView["busy"] = null;
  private problem: LockServiceView["problem"] = null;
  private code: number | null = null;
  private isLocked = false;
  private line: LockLink | null = null;
  private reaching = false;
  private asked = 0;
  /** The lock was only supposed, from Windows refusing the cursor. */
  private supposed = false;
  private closed = false;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly pace: typeof defaultPace;

  constructor(
    private readonly system: LockSystem,
    private readonly publish: (view: LockServiceView) => void,
    pace: Partial<typeof defaultPace> = {},
  ) {
    this.pace = { ...defaultPace, ...pace };
  }

  view(): LockServiceView {
    return lockServiceView(this.system.available, this.system.status(), this.busy, this.problem, this.code);
  }

  /** Installs the service, or replaces the installed one with the version this app carries. */
  async install() {
    if (this.busy || this.closed || !this.system.available) return this.view();
    this.begin("installing");
    const asked = await this.system.install().catch((): LockAnswer => "failed");
    if (typeof asked === "number") return this.end(asked === lockFileGone ? "removed" : "failed", asked);
    const done = asked === "ok" && (await this.until((status) => status.state === "running" && status.version === lockServiceVersion, this.pace.installMs));
    return this.end(asked === "declined" ? "declined" : done ? null : "failed");
  }

  /** Removes the service. It removes itself when asked; if it does not answer, an administrator removes it. */
  async remove() {
    if (this.busy || this.closed) return this.view();
    this.begin("removing");
    this.drop();
    const gone = (status: { state: LockServiceState }) => status.state === "absent";
    this.system.askRemoval();
    if (await this.until(gone, this.pace.removalMs)) return this.end(null);
    if (!this.system.available) return this.end("failed");
    const asked = await this.system.uninstall().catch((): LockAnswer => "failed");
    if (typeof asked === "number") return this.end("failed", asked);
    const done = asked === "ok" && (await this.until(gone, this.pace.uninstallMs));
    return this.end(asked === "declined" ? "declined" : done ? null : "failed");
  }

  /** Windows locked this computer: the helper is starting, and the app reaches for it. */
  locked() {
    this.isLocked = true;
    this.supposed = false;
    this.reach();
  }
  unlocked() {
    this.isLocked = false;
    this.supposed = false;
    this.drop();
  }
  /** Windows refused the cursor and there is no line: this computer may have locked without the app hearing of it. */
  need() {
    if (this.line || this.reaching || this.closed || Date.now() - this.asked < this.pace.needMs) return;
    this.asked = Date.now();
    if (!this.isLocked) this.supposed = true;
    this.isLocked = true;
    this.reach(3);
  }
  link() {
    return this.line;
  }

  close() {
    this.closed = true;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.drop();
  }

  private begin(busy: LockServiceView["busy"]) {
    this.busy = busy;
    this.problem = null;
    this.code = null;
    this.publish(this.view());
  }
  private end(problem: LockServiceView["problem"], code: number | null = null) {
    this.busy = null;
    this.problem = problem;
    this.code = code;
    const view = this.view();
    if (!this.closed) this.publish(view);
    return view;
  }
  private drop() {
    const line = this.line;
    this.line = null;
    line?.close();
  }
  private wait(ms: number) {
    return new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        resolve();
      }, ms);
      this.timers.add(timer);
    });
  }
  private async until(test: (status: { state: LockServiceState; version: string | null }) => boolean, limit: number) {
    const end = Date.now() + limit;
    while (!this.closed) {
      if (test(this.system.status())) return true;
      if (Date.now() >= end) return false;
      await this.wait(this.pace.pollMs);
    }
    return false;
  }
  /** Tries the helper's pipe until it answers: it starts a moment after the lock. */
  private reach(tries = this.pace.connectTries) {
    if (this.line || this.reaching || this.closed || !this.isLocked) return;
    if (this.system.status().state !== "running") return;
    this.reaching = true;
    void (async () => {
      try {
        for (let attempt = 0; attempt < tries && this.isLocked && !this.closed && !this.line; attempt++) {
          const line = await this.system.connect().catch(() => null);
          if (line && (!this.isLocked || this.closed)) line.close();
          else if (line) {
            this.line = line;
            line.onClose(() => {
              if (this.line !== line) return;
              this.line = null;
              // The helper may have been replaced while still locked.
              void this.wait(this.pace.connectMs).then(() => this.reach());
            });
          } else await this.wait(this.pace.connectMs);
        }
      } finally {
        this.reaching = false;
        // Nobody answered: it was another protected screen (an administrator prompt), not the lock.
        if (this.supposed && !this.line) this.isLocked = false;
        this.supposed = false;
      }
    })();
  }
}

/**
 * Keyboard and mouse played on this computer, through the lock screen service when Windows shuts the app out.
 * - While Windows says where the cursor is, everything is played as always.
 * - When it does not (a protected screen) and the service's helper is on the line, the helper plays it. The session
 *   goes on from the last place the cursor was known to be, since nobody on this side can read it.
 * - With no helper, the cursor stays unknown, and the session refuses or gives back as it does without the service.
 */
export class LockAwareInject implements InjectSystem {
  private at: Point | null = null;
  private line: LockLink | null = null;

  constructor(
    private readonly native: InjectSystem,
    private readonly lock: Pick<LockService, "link" | "need">,
    /** A point of the desktop as Windows takes absolute moves: 0 to 65535 each way. */
    private readonly normalized: (point: Point) => { nx: number; ny: number },
  ) {}

  screens() {
    return this.native.screens();
  }
  cursor() {
    const real = this.native.cursor();
    if (real) {
      this.line = null;
      this.at = real;
      return real;
    }
    this.line = this.lock.link();
    if (!this.line) {
      this.lock.need();
      return null;
    }
    if (!this.at) {
      const [first] = this.native.screens();
      this.at = first ? { x: first.x + Math.round(first.width / 2), y: first.y + Math.round(first.height / 2) } : { x: 0, y: 0 };
    }
    return this.at;
  }
  move(point: Point) {
    this.at = point;
    if (this.line) this.line.send({ k: "move", ...this.normalized(point) });
    else this.native.move(point);
  }
  button(button: MouseButton, down: boolean) {
    if (this.line) this.line.send({ k: "button", button, down });
    else this.native.button(button, down);
  }
  wheel(delta: number, horizontal: boolean) {
    if (this.line) this.line.send({ k: "wheel", delta, horizontal });
    else this.native.wheel(delta, horizontal);
  }
  key(key: KeyStroke, down: boolean) {
    if (this.line) this.line.send({ k: "key", key, down });
    else this.native.key(key, down);
  }
}

/** Test instances never touch Windows' services: this stand-in keeps a state of its own. `start` may be "running",
 * "old" (an earlier version installed) or anything else for absent; "decline" plays a refused administrator prompt,
 * and "removed" a service file that security software took away right after the copy. */
export class ScriptedLock implements LockSystem {
  readonly available = true;
  private state: LockServiceState;
  private version: string | null;
  private readonly declines: boolean;
  private readonly removes: boolean;

  constructor(start = "") {
    this.declines = start === "decline";
    this.removes = start === "removed";
    this.state = start === "running" || start === "old" ? "running" : "absent";
    this.version = start === "running" ? lockServiceVersion : start === "old" ? "0.9.0" : null;
  }
  status() {
    return { state: this.state, version: this.version };
  }
  async install() {
    await new Promise((resolve) => setTimeout(resolve, 300));
    if (this.declines) return "declined" as const;
    if (this.removes) return lockFileGone;
    this.state = "running";
    this.version = lockServiceVersion;
    return "ok" as const;
  }
  askRemoval() {
    setTimeout(() => {
      this.state = "absent";
      this.version = null;
    }, 300);
  }
  async uninstall() {
    return "ok" as const;
  }
  async connect() {
    return null;
  }
}
