import { setTimeout as wait } from "node:timers/promises";
import {
  ddcFeatures,
  imageResult,
  isDdcFeature,
  noLevels,
  requestImageLevel,
  verifyImageLevel,
  type DdcFeature,
  type ImageFeature,
  type ImageLevel,
  type ImageLevels,
  type ImageResult,
} from "../../shared/imageLevels";
import { closeMonitor, openMonitor, readLevel, sameMonitor, sendLevel, type OpenMonitor } from "./probe";
import { readSdr, sendSdr } from "./sdr";

// DDC/CI wants a pause between two commands to the same monitor; some (the ASUS here) fail calls sent back to back.
const gapMs = 60;

// Brightness and contrast with each monitor kept open between calls, so a slider step costs one VCP write and one
// read, not a new process and a fresh enumeration. A failed call reopens the monitor once (it may have been unplugged
// or woken up). SDR brightness goes to Windows, not to the monitor. reset() releases every handle and tolerates
// repeated calls.
export class PictureMonitors {
  private readonly open = new Map<string, OpenMonitor>();
  private readonly known = new Map<string, Partial<Record<DdcFeature, ImageLevel>>>();
  private readonly last = new Map<string, number>();

  async read(id: string, name: string): Promise<ImageLevels> {
    const levels: ImageLevels = { ...noLevels };
    for (const feature of ddcFeatures) levels[feature] = await this.withHandle(id, name, (handle) => readLevel(handle, feature));
    this.known.set(id, { ...(levels.brightness ? { brightness: levels.brightness } : {}), ...(levels.contrast ? { contrast: levels.contrast } : {}) });
    levels.sdr = readSdr(id);
    return levels;
  }

  async set(id: string, name: string, feature: ImageFeature, value: number): Promise<ImageResult> {
    if (!isDdcFeature(feature)) return this.setSdr(id, value);
    // The range comes from a reading of this monitor: the last one, or a fresh one (a profile may write first).
    const before = this.known.get(id)?.[feature] ?? (await this.withHandle(id, name, (handle) => readLevel(handle, feature)));
    const sent = await this.withHandle<ImageResult | "sent">(id, name, (handle) =>
      requestImageLevel(
        value,
        before,
        () => true,
        () => sendLevel(handle, feature, value),
      ),
    );
    if (sent === null) return imageResult("missingTarget");
    if (sent !== "sent") return sent;
    // Monitors need a moment before they answer for the value they just took.
    await wait(120);
    const after = await this.withHandle(id, name, (handle) => readLevel(handle, feature));
    if (after) this.known.set(id, { ...this.known.get(id), [feature]: after });
    return verifyImageLevel(value, after);
  }

  reset() {
    for (const monitor of this.open.values()) closeMonitor(monitor);
    this.open.clear();
    this.known.clear();
    this.last.clear();
  }

  private async setSdr(id: string, value: number): Promise<ImageResult> {
    const sent = requestImageLevel(
      value,
      readSdr(id),
      () => true,
      () => sendSdr(id, value),
    );
    if (sent !== "sent") return sent;
    await wait(60);
    return verifyImageLevel(value, readSdr(id));
  }

  private async withHandle<Result>(id: string, name: string, work: (handle: unknown) => Result | null): Promise<Result | null> {
    for (let attempt = 0; attempt < 2; attempt++) {
      let monitor = this.open.get(id);
      if (monitor && (monitor.name !== name || !sameMonitor(id, monitor))) {
        closeMonitor(monitor);
        this.open.delete(id);
        monitor = undefined;
      }
      if (!monitor) {
        const opened = openMonitor(id, name);
        if (typeof opened === "string") return null;
        this.open.set(id, opened);
        monitor = opened;
      }
      const pause = gapMs - (performance.now() - (this.last.get(id) ?? 0));
      if (pause > 0) await wait(pause);
      let result: Result | null;
      try {
        result = work(monitor.handle);
      } finally {
        this.last.set(id, performance.now());
      }
      if (result !== null) return result;
      closeMonitor(monitor);
      this.open.delete(id);
    }
    return null;
  }
}
