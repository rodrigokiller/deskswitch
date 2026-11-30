import { autoUpdater, type ProgressInfo, type UpdateInfo } from "electron-updater";
import { nextUpdate, type UpdateEvent, type UpdateStatus } from "../shared/update";

const firstCheckMs = 15_000;
const checkEveryMs = 4 * 60 * 60 * 1000;
// Long enough for the window to show that it is closing to install.
const installDelayMs = 400;

export interface UpdateService {
  current(): UpdateStatus;
  check(): UpdateStatus;
  install(): boolean;
  close(): void;
}

// The updater of the installed app: a check shortly after opening and every four hours, with the download starting on
// its own. Whoever creates it releases its timers and listeners with close(), which tolerates repeated calls.
export class Updates implements UpdateService {
  private status: UpdateStatus;
  private readonly timers: ReturnType<typeof setTimeout>[] = [];
  private readonly listeners: [string, (...args: never[]) => void][] = [];
  private closed = false;

  constructor(
    enabled: boolean,
    private readonly publish: (status: UpdateStatus) => void,
  ) {
    this.status = enabled ? { state: "idle" } : { state: "off" };
    if (!enabled) return;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    this.on("checking-for-update", () => this.apply({ type: "checking" }));
    this.on("update-available", (info: UpdateInfo) => this.apply({ type: "available", version: info.version }));
    this.on("update-not-available", () => this.apply({ type: "none", at: Date.now() }));
    this.on("download-progress", (progress: ProgressInfo) => this.apply({ type: "progress", percent: progress.percent }));
    this.on("update-downloaded", (info: UpdateInfo) => this.apply({ type: "downloaded", version: info.version }));
    this.on("error", (error: Error) => this.apply({ type: "error", message: error?.message ?? String(error), at: Date.now() }));
    this.timers.push(setTimeout(() => this.check(), firstCheckMs));
    this.timers.push(setInterval(() => this.check(), checkEveryMs));
  }

  current() {
    return this.status;
  }

  check() {
    if (this.closed || this.status.state === "off") return this.status;
    autoUpdater.checkForUpdates().catch((error: unknown) => this.apply({ type: "error", message: error instanceof Error ? error.message : String(error), at: Date.now() }));
    return this.status;
  }

  // Quits, installs and opens the new version, with no installer window: the same silent install the updater runs
  // when the app quits with a version ready. Only a downloaded version is installed. The window says so first, then
  // the app closes a moment later, so the press answers at once.
  install() {
    if (this.closed || this.status.state !== "ready") return false;
    this.status = { state: "installing", version: this.status.version };
    this.publish(this.status);
    this.timers.push(setTimeout(() => autoUpdater.quitAndInstall(true, true), installDelayMs));
    return true;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    for (const timer of this.timers) clearTimeout(timer);
    for (const [event, listener] of this.listeners) autoUpdater.off(event as "error", listener as never);
    this.timers.length = 0;
    this.listeners.length = 0;
  }

  private on(event: string, listener: (...args: never[]) => void) {
    autoUpdater.on(event as "error", listener as never);
    this.listeners.push([event, listener]);
  }

  private apply(event: UpdateEvent) {
    if (this.closed) return;
    const next = nextUpdate(this.status, event);
    if (next === this.status) return;
    this.status = next;
    this.publish(next);
  }
}

// A test instance with DESKSWITCH_TEST_UPDATE=play: nothing is fetched and nothing installs. The first check finds
// this version is the latest; the next one finds a newer version, downloads it in two steps and has it ready.
export class ScriptedUpdates implements UpdateService {
  private status: UpdateStatus = { state: "idle" };
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private checks = 0;
  private closed = false;

  private readonly next: string;

  constructor(
    current: string,
    private readonly publish: (status: UpdateStatus) => void,
  ) {
    const [major = 0, minor = 0] = current.split(".").map(Number);
    this.next = `${major}.${minor + 1}.0`;
  }

  current() {
    return this.status;
  }
  check() {
    if (this.closed || this.status.state === "checking" || this.status.state === "downloading" || this.status.state === "ready") return this.status;
    this.apply({ type: "checking" });
    const steps: [number, UpdateEvent][] =
      ++this.checks === 1
        ? [[500, { type: "none", at: Date.now() }]]
        : [
            [500, { type: "available", version: this.next }],
            [900, { type: "progress", percent: 42 }],
            [1500, { type: "downloaded", version: this.next }],
          ];
    for (const [ms, event] of steps) {
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        this.apply(event);
      }, ms);
      this.timers.add(timer);
    }
    return this.status;
  }
  // Says it is installing, as the real one does, and stays open: nothing installs in a test.
  install() {
    if (this.closed || this.status.state !== "ready") return false;
    this.status = { state: "installing", version: this.status.version };
    this.publish(this.status);
    return true;
  }
  close() {
    this.closed = true;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }
  private apply(event: UpdateEvent) {
    if (this.closed) return;
    this.status = nextUpdate(this.status, event);
    this.publish(this.status);
  }
}
