import { autoUpdater, type ProgressInfo, type UpdateInfo } from "electron-updater";
import { nextUpdate, type UpdateEvent, type UpdateStatus } from "../shared/update";

const firstCheckMs = 15_000;
const checkEveryMs = 4 * 60 * 60 * 1000;

// The updater of the installed app: a check shortly after opening and every four hours, with the download starting on
// its own. Whoever creates it releases its timers and listeners with close(), which tolerates repeated calls.
export class Updates {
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

  // Quits, installs and opens the new version. Only a downloaded version is installed.
  install() {
    if (this.closed || this.status.state !== "ready") return false;
    setImmediate(() => autoUpdater.quitAndInstall(false, true));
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
