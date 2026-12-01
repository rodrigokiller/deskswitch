import { utilityProcess, type UtilityProcess } from "electron";
import { join } from "node:path";
import { usbDevices, type UsbDevice } from "../shared/usbFollow";
import type { UsbSystem } from "./usbFollow";
import type { UsbAnswer, UsbAsk } from "./usbWorker";

export type NativeUsb = typeof import("./native/usbDevices");

// The USB process, started at the first look and killed with the app. A look that gets no answer in time, or a process
// that died, counts as "could not look": the follower then changes nothing.
export class ProcessUsb implements UsbSystem {
  private worker: UtilityProcess | null = null;
  private readonly waiting = new Map<number, (devices: UsbDevice[] | null) => void>();
  private next = 0;
  private closed = false;

  list(): Promise<UsbDevice[] | null> {
    if (this.closed) return Promise.resolve(null);
    const worker = this.worker ?? this.start();
    const id = ++this.next;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        resolve(null);
      }, 5_000);
      this.waiting.set(id, (devices) => {
        clearTimeout(timer);
        resolve(devices);
      });
      worker.postMessage({ id } satisfies UsbAsk);
    });
  }
  private start() {
    const worker = utilityProcess.fork(join(__dirname, "usbWorker.js"), [], { serviceName: "DeskSwitch USB" });
    worker.on("message", (answer: UsbAnswer) => {
      const done = this.waiting.get(answer.id);
      this.waiting.delete(answer.id);
      done?.(answer.instances && usbDevices(answer.instances));
    });
    worker.once("exit", () => {
      if (this.worker === worker) this.worker = null;
      for (const [id, done] of this.waiting) {
        this.waiting.delete(id);
        done(null);
      }
    });
    this.worker = worker;
    return worker;
  }
  close() {
    this.closed = true;
    const worker = this.worker;
    this.worker = null;
    worker?.kill();
  }
}

// Test instances never list the owner's USB devices. This stand-in has a keyboard and a mouse of its own; with
// DESKSWITCH_TEST_USB=play the keyboard leaves and comes back every five seconds, as with a button switch being pressed,
// and with DESKSWITCH_TEST_USB=deskhop a DeskHop board is plugged in as well.
export class ScriptedUsb implements UsbSystem {
  private readonly started = Date.now();
  constructor(
    private readonly mode: string | undefined,
    private readonly periodMs = 5_000,
  ) {}
  async list(): Promise<UsbDevice[]> {
    const away = this.mode === "play" && Math.floor((Date.now() - this.started) / this.periodMs) % 2 === 1;
    return [
      ...(away ? [] : [{ key: "VID_1A2B&PID_0001", name: "Teclado de teste" }]),
      { key: "VID_1A2B&PID_0002", name: "Mouse de teste" },
      ...(this.mode === "deskhop" ? [{ key: "VID_1209&PID_C000", name: "DeskHop Switch" }] : []),
    ];
  }
  close() {}
}
