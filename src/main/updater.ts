import { app, net } from "electron";
import { autoUpdater, type ProgressInfo, type UpdateInfo } from "electron-updater";
import { nextUpdate, type UpdateEvent, type UpdateStatus } from "../shared/update";
import { newerVersion, stagedManifest, stagedManifestName } from "../shared/stagedUpdate";
import type { StagedUpdate } from "./stagedUpdate";

const firstCheckMs = 15_000;
const checkEveryMs = 4 * 60 * 60 * 1000;
// Long enough for the window to show that it is closing to install.
const installDelayMs = 400;
const releases = "https://github.com/rodrigokiller/deskswitch/releases/download";

export interface UpdateService {
  current(): UpdateStatus;
  check(): UpdateStatus;
  install(): boolean;
  /** The app is quitting on its own: a version prepared beside it goes in now. */
  quitting?(): void;
  close(): void;
}

export interface UpdateOptions {
  /** The installed app, which follows GitHub Releases. */
  installed: boolean;
  /** Prepares versions beside the installed app; null keeps to the installer. */
  staged: StagedUpdate | null;
  /** A test instance run from a copy of the packaged app: a local folder stands in for GitHub. */
  testFeed?: string;
}

// The updater of the installed app: a check shortly after opening and every four hours. A newer version is prepared
// beside the app while it runs (download, then unpack), so a restart only swaps two folders; when that fails anywhere,
// the installer is downloaded instead and runs, silently, when the app quits or restarts. Whoever creates it releases
// its timers and listeners with close(), which tolerates repeated calls.
export class Updates implements UpdateService {
  private status: UpdateStatus;
  private readonly timers: ReturnType<typeof setTimeout>[] = [];
  private readonly listeners: [string, (...args: never[]) => void][] = [];
  private readonly staged: StagedUpdate | null;
  private readonly testFeed: string | undefined;
  private mode: "staged" | "installer" | null = null;
  private preparing = false;
  private swapped = false;
  private closed = false;

  constructor(
    options: UpdateOptions,
    private readonly publish: (status: UpdateStatus) => void,
  ) {
    this.staged = options.staged;
    this.testFeed = options.testFeed;
    const enabled = options.installed || !!options.testFeed;
    this.status = enabled ? { state: "idle" } : { state: "off" };
    if (enabled) void this.staged?.tidy();
    if (!enabled || options.testFeed) return;
    autoUpdater.autoDownload = !this.staged;
    autoUpdater.autoInstallOnAppQuit = true;
    this.on("checking-for-update", () => this.apply({ type: "checking" }));
    this.on("update-available", (info: UpdateInfo) => {
      if (!this.staged) return this.apply({ type: "available", version: info.version });
      // The same version already prepared or on its way stays as it is.
      if ((this.status.state === "ready" || this.preparing) && "version" in this.status && this.status.version === info.version) return;
      void this.prepareStaged(info.version, `${releases}/v${info.version}/${stagedManifestName}`);
    });
    this.on("update-not-available", () => this.apply({ type: "none", at: Date.now() }));
    this.on("download-progress", (progress: ProgressInfo) => this.apply({ type: "progress", percent: progress.percent }));
    this.on("update-downloaded", (info: UpdateInfo) => {
      this.mode = "installer";
      this.apply({ type: "downloaded", version: info.version });
    });
    this.on("error", (error: Error) => this.apply({ type: "error", message: error?.message ?? String(error), at: Date.now() }));
    this.timers.push(setTimeout(() => this.check(), firstCheckMs));
    this.timers.push(setInterval(() => this.check(), checkEveryMs));
  }

  current() {
    return this.status;
  }

  check() {
    if (this.closed || this.status.state === "off" || this.status.state === "installing" || this.preparing) return this.status;
    if (this.testFeed) void this.checkFeed(this.testFeed);
    else autoUpdater.checkForUpdates().catch((error: unknown) => this.fail(error));
    return this.status;
  }

  // Quits, installs and opens the new version. Prepared beside the app, the restart only swaps the folders; otherwise
  // the installer runs silently. The window says so first, then the app closes a moment later, so the press answers at
  // once.
  install() {
    if (this.closed || this.status.state !== "ready") return false;
    this.status = { state: "installing", version: this.status.version };
    this.publish(this.status);
    const fast = this.mode === "staged";
    this.timers.push(
      setTimeout(() => {
        if (!fast) return autoUpdater.quitAndInstall(true, true);
        if (this.swap(true)) return app.quit();
        this.status = { state: "error", error: "other", at: Date.now() };
        this.publish(this.status);
      }, installDelayMs),
    );
    return true;
  }

  // Quitting with a version prepared beside the app: it goes in now. When Restart and update was pressed and the app
  // quits before the swap started, the swap still runs and opens the app again.
  quitting() {
    if (this.mode !== "staged") return;
    if (this.status.state === "ready") this.swap(false);
    else if (this.status.state === "installing") this.swap(true);
  }

  private swap(relaunch: boolean) {
    if (this.swapped || !this.staged) return this.swapped;
    this.swapped = this.staged.swap(relaunch);
    return this.swapped;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.staged?.cancel();
    for (const timer of this.timers) clearTimeout(timer);
    for (const [event, listener] of this.listeners) autoUpdater.off(event as "error", listener as never);
    this.timers.length = 0;
    this.listeners.length = 0;
  }

  private async checkFeed(feed: string) {
    this.apply({ type: "checking" });
    try {
      const url = `${feed}/${stagedManifestName}`;
      const response = await net.fetch(url, { cache: "no-store" });
      const manifest = response.ok ? stagedManifest(await response.json()) : null;
      if (!manifest) throw new Error(`Staged manifest: HTTP ${response.status} or not in shape`);
      if (!newerVersion(manifest.version, app.getVersion())) return this.apply({ type: "none", at: Date.now() });
      await this.prepareStaged(manifest.version, url);
    } catch (error) {
      this.fail(error);
    }
  }

  private async prepareStaged(version: string, manifestUrl: string) {
    if (!this.staged || this.preparing || this.closed) return;
    this.preparing = true;
    this.mode = null;
    this.apply({ type: "available", version });
    try {
      await this.staged.prepare(manifestUrl, (phase, percent) => this.apply(phase === "download" ? { type: "progress", percent } : { type: "preparing", percent }));
      this.mode = "staged";
      this.apply({ type: "downloaded", version, fast: true });
    } catch (error) {
      console.error("Staged update:", error);
      if (this.closed) return;
      if (this.testFeed) return this.fail(error);
      // The way back: electron-updater downloads the installer, as before.
      autoUpdater.downloadUpdate().catch((reason: unknown) => this.fail(reason));
    } finally {
      this.preparing = false;
    }
  }

  private fail(error: unknown) {
    this.apply({ type: "error", message: error instanceof Error ? error.message : String(error), at: Date.now() });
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
    if (this.closed || this.status.state === "checking" || this.status.state === "downloading" || this.status.state === "preparing" || this.status.state === "ready") return this.status;
    this.apply({ type: "checking" });
    const steps: [number, UpdateEvent][] =
      ++this.checks === 1
        ? [[500, { type: "none", at: Date.now() }]]
        : [
            [500, { type: "available", version: this.next }],
            [900, { type: "progress", percent: 42 }],
            [1300, { type: "preparing", percent: 60 }],
            [1800, { type: "downloaded", version: this.next, fast: true }],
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
