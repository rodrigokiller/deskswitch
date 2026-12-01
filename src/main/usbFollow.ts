import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { defaultUsb, deskhopKey, noPresence, observe, usbSettings, type Presence, type UsbDevice, type UsbSettings, type UsbView } from "../shared/usbFollow";

/** The USB devices plugged into this computer (a process of its own in the app, a script in tests); null when it could not look. */
export interface UsbSystem {
  list(): Promise<UsbDevice[] | null>;
  close(): void;
}
export interface UsbHooks {
  /** Saved profiles, to name the one applied. */
  profiles(): { id: string; name: string }[];
  /** Applies a profile as a click would, for a device that arrived or left; false when it could not be started. */
  run(id: string, way: "arrived" | "left"): boolean;
  publish(view: UsbView): void;
}
const defaultPace = { pollMs: 2_000, settleMs: 3_000, wakeMs: 15_000 };

// Following a button USB switch on this computer: settings in usb.json, off until the owner turns it on and picks the
// device. While on, the device is looked for every couple of seconds; when it leaves or arrives for good, the profile
// chosen for that is applied, once. Nothing happens at the first look, after the computer wakes, or when the look
// itself failed. close() stops the timer and the USB process, and tolerates repeated calls.
export class UsbFollow {
  private settings: UsbSettings = defaultUsb;
  private presence: Presence = noPresence;
  private since: number | null = null;
  private deskhop = false;
  private available = true;
  private last: UsbView["last"] = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private looking = false;
  private saving: Promise<unknown> = Promise.resolve();
  private closed = false;
  private readonly file: string;
  private readonly pace: typeof defaultPace;

  constructor(
    folder: string,
    private readonly system: UsbSystem,
    private readonly hooks: UsbHooks,
    pace: Partial<typeof defaultPace> = {},
  ) {
    this.file = join(folder, "usb.json");
    this.pace = { ...defaultPace, ...pace };
  }

  async start() {
    try {
      this.settings = usbSettings(JSON.parse(await readFile(this.file, "utf8"))) ?? defaultUsb;
    } catch {}
    if (!this.closed) this.apply();
  }

  view(): UsbView {
    const following = this.settings.enabled && !!this.settings.device;
    return {
      settings: this.settings,
      available: this.available,
      present: following ? this.presence.known : null,
      since: following ? this.since : null,
      deskhop: this.deskhop,
      last: this.last,
    };
  }

  async update(patch: unknown) {
    const next = usbSettings({ ...this.settings, ...(patch && typeof patch === "object" ? patch : {}) });
    if (!next) throw new Error("Invalid USB settings");
    // Another device, or following turned off and on: where it is has to be looked at again before anything counts.
    if (next.device?.key !== this.settings.device?.key || next.enabled !== this.settings.enabled) {
      this.presence = noPresence;
      this.since = null;
    }
    await this.persist(next);
    this.apply();
    return this.view();
  }

  /** The devices plugged in now, for the owner to pick from; this look also says whether a DeskHop board is there. */
  async devices(): Promise<UsbDevice[]> {
    const list = await this.look();
    this.publish();
    return list ?? [];
  }

  /** The computer woke: USB devices come back one by one, and none of that is the switch being pressed. */
  woke() {
    this.presence = { ...this.presence, pending: null, quietUntil: Date.now() + this.pace.wakeMs };
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.system.close();
  }

  private apply() {
    const following = this.settings.enabled && !!this.settings.device;
    if (following && !this.timer) {
      this.timer = setInterval(() => void this.tick(), this.pace.pollMs);
      void this.tick();
    } else if (!following && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.publish();
  }

  private async look() {
    const list = this.closed ? null : await this.system.list().catch(() => null);
    this.available = list !== null;
    if (list) this.deskhop = list.some((item) => item.key === deskhopKey);
    return list;
  }

  private async tick() {
    if (this.looking || this.closed) return;
    this.looking = true;
    try {
      const device = this.settings.device;
      const list = await this.look();
      // A look that failed says nothing about the device.
      if (!list || !device || !this.settings.enabled || this.settings.device?.key !== device.key) return this.publish();
      const before = this.presence.known;
      const { state, change } = observe(
        this.presence,
        list.some((item) => item.key === device.key),
        Date.now(),
        this.pace.settleMs,
      );
      this.presence = state;
      if (change) {
        const id = change === "arrived" ? this.settings.arrive : this.settings.leave;
        const profile = id ? this.hooks.profiles().find((item) => item.id === id) : undefined;
        this.since = Date.now();
        this.last = { at: this.since, way: change, profile: profile?.name ?? null, ran: profile ? this.hooks.run(profile.id, change) : false };
      }
      if (change || before !== state.known) this.publish();
    } finally {
      this.looking = false;
    }
  }

  private publish() {
    if (!this.closed) this.hooks.publish(this.view());
  }

  private persist(next: UsbSettings) {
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
}
