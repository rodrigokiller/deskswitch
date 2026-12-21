import { utilityProcess, type UtilityProcess } from "electron";
import { join } from "node:path";
import { clampToDesktop, crossing, desktopBounds, type KeyStroke, type MouseButton, type Point, type ScreenRect } from "../shared/input";
import type { CaptureSystem, InjectSystem } from "./input";
import type { CaptureCommand, CaptureEvent, Zones } from "./inputWorker";

// The hooks live in the input process, started when sending is turned on and killed when it is turned off or the app
// ends. A process that dies on its own counts as a failure: sending stops and Settings says so.
export class ProcessCapture implements CaptureSystem {
  private worker: UtilityProcess | null = null;
  private listener: ((event: CaptureEvent) => void) | null = null;

  start(listener: (event: CaptureEvent) => void) {
    this.listener = listener;
    if (!this.worker) {
      const worker = utilityProcess.fork(join(__dirname, "inputWorker.js"), [], { serviceName: "DeskSwitch input" });
      worker.on("message", (event: CaptureEvent) => this.listener?.(event));
      worker.once("exit", () => {
        if (this.worker !== worker) return;
        this.worker = null;
        this.listener?.({ k: "failed" });
      });
      this.worker = worker;
    }
    this.send({ cmd: "start" });
  }
  zones(zones: Zones) {
    this.send({ cmd: "zones", zones });
  }
  forward(park: Point) {
    this.send({ cmd: "forward", park });
  }
  stop(place: Point | null) {
    this.send({ cmd: "stop", place });
  }
  arm(on: boolean) {
    this.send({ cmd: "arm", on });
  }
  forget() {
    this.send({ cmd: "forget" });
  }
  close() {
    const worker = this.worker;
    this.worker = null;
    this.listener = null;
    worker?.kill();
  }
  private send(command: CaptureCommand) {
    this.worker?.postMessage(command);
  }
}

// Test instances never hook the owner's keyboard and mouse. With DESKSWITCH_TEST_INPUT=play, this stand-in plays one
// trip: the cursor pushes past the right edge to the computer placed there, moves, clicks, finds the waiting cursor moved
// by another program a few times (as a game in front does), types "a", and comes back left.
export class ScriptedCapture implements CaptureSystem {
  private listener: ((event: CaptureEvent) => void) | null = null;
  private played = false;
  private readonly timers: ReturnType<typeof setTimeout>[] = [];

  constructor(private readonly play: boolean) {}

  start(listener: (event: CaptureEvent) => void) {
    this.listener = listener;
    this.later(0, { k: "ready" });
  }
  zones(zones: Zones) {
    // Taking the computer off the right and placing it there again plays the trip once more.
    if (!zones.neighbors.some((item) => item.side === "right")) this.played = false;
    if (!this.play || this.played || !zones.neighbors.some((item) => item.side === "right") || !zones.screens.length) return;
    const bounds = desktopBounds(zones.screens);
    const from = clampToDesktop(zones.screens, { x: bounds.x + bounds.width - 1, y: bounds.y + Math.round(bounds.height / 2) });
    const crossed = crossing(zones.screens, zones.portals, zones.neighbors, from, { x: from.x + 6, y: from.y });
    if (!crossed) return;
    this.played = true;
    // As the input process does, crossing starts the sending at once.
    this.later(200, { k: "cross", crossing: crossed });
    this.trip();
  }
  forward() {}
  private trip() {
    const a: KeyStroke = { vk: 0x41, scan: 0x1e, extended: false };
    const steps: CaptureEvent[] = [
      { k: "delta", dx: 60, dy: 0 },
      { k: "delta", dx: 60, dy: 10 },
      { k: "button", button: "left" as MouseButton, down: true },
      { k: "button", button: "left" as MouseButton, down: false },
      { k: "displaced", count: 3, confined: false },
      { k: "key", key: a, down: true },
      { k: "key", key: a, down: false },
      { k: "delta", dx: -5000, dy: 0 },
    ];
    steps.forEach((event, index) => this.later(400 + index * 60, event));
  }
  stop() {}
  arm() {}
  forget() {}
  close() {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.length = 0;
    this.listener = null;
  }
  private later(ms: number, event: CaptureEvent) {
    this.timers.push(setTimeout(() => this.listener?.(event), ms));
  }
}

/** Test instances never press a key on the owner's desktop: this stand-in keeps a cursor of its own and counts.
 * `lockAtClick` plays a locked computer: that click (the first is 1) brings its password prompt, and from then on
 * Windows no longer says where the cursor is. */
export class RecordedInject implements InjectSystem {
  private at: Point = { x: 0, y: 0 };
  private clicks = 0;
  constructor(
    readonly layout: () => ScreenRect[],
    private readonly lockAtClick = 0,
  ) {}
  screens() {
    return this.layout();
  }
  cursor() {
    return this.lockAtClick > 0 && this.clicks >= this.lockAtClick ? null : this.at;
  }
  move(point: Point) {
    this.at = point;
  }
  button(_button: MouseButton, down: boolean) {
    if (down) this.clicks++;
  }
  wheel() {}
  key() {}
}
