import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { InputService, type CaptureSystem, type InjectSystem, type InputPeer } from "./input";
import type { CaptureEvent } from "./inputWorker";
import type { KeyStroke, MouseButton, Point, ScreenRect } from "../shared/input";

const desk: ScreenRect[] = [{ id: "asus", x: 0, y: 0, width: 2560, height: 1440 }];
const laptop: ScreenRect[] = [{ id: "panel", x: 0, y: 0, width: 1920, height: 1080 }];
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

class TestCapture implements CaptureSystem {
  listener: ((event: CaptureEvent) => void) | null = null;
  stops: (Point | null)[] = [];
  armed = false;
  start(listener: (event: CaptureEvent) => void) {
    this.listener = listener;
  }
  zones() {}
  forward() {}
  stop(place: Point | null) {
    this.stops.push(place);
  }
  arm(on: boolean) {
    this.armed = on;
  }
  close() {}
  emit(event: CaptureEvent) {
    this.listener?.(event);
  }
}
class TestInject implements InjectSystem {
  at: Point = { x: 0, y: 0 };
  keys: string[] = [];
  buttons: string[] = [];
  screens() {
    return laptop;
  }
  cursor() {
    return this.at;
  }
  move(point: Point) {
    this.at = point;
  }
  button(button: MouseButton, down: boolean) {
    this.buttons.push(`${button}:${down ? "down" : "up"}`);
  }
  wheel() {}
  key(key: KeyStroke, down: boolean) {
    this.keys.push(`${key.vk}:${down ? "down" : "up"}`);
  }
}

// A desktop and a notebook, wired by memory as a Sync session would. The notebook sits to the right of the desktop.
async function pair(notebookMode: "receive" | "off" = "receive") {
  const folders = await Promise.all([mkdtemp(join(tmpdir(), "ds-input-a-")), mkdtemp(join(tmpdir(), "ds-input-b-"))]);
  const capture = new TestCapture();
  const inject = new TestInject();
  const homeCalls: number[] = [];
  let online = true;
  const peer =
    (id: string, name: string, accepts: () => boolean): (() => InputPeer[]) =>
    () => [{ id, name, online, accepts: accepts() }];
  // eslint-disable-next-line prefer-const
  let desktop: InputService, notebook: InputService;
  const hooks = (self: "desktop" | "notebook") => ({
    peers: self === "desktop" ? peer("nb", "Notebook", () => notebook.accepts()) : peer("pc", "Desktop", () => desktop.accepts()),
    send: (_peer: string, message: unknown) => {
      if (!online) return false;
      queueMicrotask(() => (self === "desktop" ? notebook : desktop).message(self === "desktop" ? "pc" : "nb", message));
      return true;
    },
    screens: () => ({ screens: self === "desktop" ? desk : laptop, portals: [] }),
    follow: () => null,
    homeAccelerator: () => "Ctrl+Alt+Shift+Home",
    bringHome: () => void homeCalls.push(Date.now()),
    publish: () => {},
  });
  desktop = new InputService(folders[0]!, capture, new TestInject(), hooks("desktop"));
  notebook = new InputService(folders[1]!, new TestCapture(), inject, hooks("notebook"));
  await desktop.start();
  await notebook.start();
  await desktop.update({ mode: "both", neighbors: { nb: "right" } });
  await notebook.update({ mode: notebookMode });
  const cross = () => capture.emit({ k: "cross", crossing: { peer: "nb", entry: { kind: "side", side: "left", ratio: 0.5 }, park: { x: 2559, y: 720 } } });
  return {
    desktop,
    notebook,
    capture,
    inject,
    homeCalls,
    cross,
    drop: () => {
      online = false;
      desktop.peerGone("nb");
      notebook.peerGone("pc");
    },
    cleanup: async () => {
      desktop.close();
      notebook.close();
      await Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true })));
    },
  };
}

test("crossing to the notebook moves its cursor, plays the events, and pushing back left returns", async () => {
  const { desktop, notebook, capture, inject, cross, cleanup } = await pair();
  cross();
  await settle();
  assert.equal(desktop.view().state.role, "sending");
  assert.equal(notebook.view().state.role, "receiving");
  assert.deepEqual(inject.at, { x: 0, y: 540 });
  capture.emit({ k: "delta", dx: 100, dy: 20 });
  capture.emit({ k: "key", key: { vk: 0x41, scan: 0x1e, extended: false }, down: true });
  capture.emit({ k: "key", key: { vk: 0x41, scan: 0x1e, extended: false }, down: false });
  await settle();
  assert.deepEqual(inject.at, { x: 100, y: 560 });
  assert.deepEqual(inject.keys, ["65:down", "65:up"]);
  capture.emit({ k: "delta", dx: -500, dy: 0 });
  await settle();
  assert.equal(desktop.view().state.role, "idle");
  assert.equal(notebook.view().state.role, "idle");
  // Back on the desktop at the same height, on its right edge.
  assert.deepEqual(capture.stops.at(-1), { x: 2559, y: Math.round((560 / 1079) * 1439) });
  assert.equal(desktop.view().last?.role, "sent");
  assert.equal(notebook.view().last?.events, 4);
  await cleanup();
});

test("a dropped connection releases what the notebook held down; the way home ends sending and brings the screens", async () => {
  const first = await pair();
  first.cross();
  await settle();
  first.capture.emit({ k: "key", key: { vk: 0x10, scan: 0x2a, extended: false }, down: true });
  first.capture.emit({ k: "button", button: "left", down: true });
  await settle();
  first.drop();
  assert.deepEqual(first.inject.keys, ["16:down", "16:up"]);
  assert.deepEqual(first.inject.buttons, ["left:down", "left:up"]);
  assert.equal(first.desktop.view().state.role, "idle");
  await first.cleanup();

  const second = await pair();
  second.cross();
  await settle();
  for (const vk of [0xa2, 0xa4, 0xa0]) second.capture.emit({ k: "key", key: { vk, scan: 1, extended: false }, down: true });
  second.capture.emit({ k: "key", key: { vk: 0x24, scan: 0x47, extended: true }, down: true });
  await settle();
  assert.equal(second.desktop.view().state.role, "idle");
  assert.equal(second.homeCalls.length, 1);
  // The modifiers the notebook got are released; the Home key itself never reached it.
  assert.deepEqual(second.inject.keys, ["162:down", "164:down", "160:down", "162:up", "164:up", "160:up"]);
  await second.cleanup();
});

test("the way home pressed on either computer ends the session on both", async () => {
  // On the notebook that is receiving: it lets go of what was held and the desktop gets its keyboard and mouse back.
  const first = await pair();
  first.cross();
  await settle();
  first.capture.emit({ k: "key", key: { vk: 0x10, scan: 0x2a, extended: false }, down: true });
  await settle();
  assert.equal(first.notebook.view().state.role, "receiving");
  first.notebook.home();
  await settle();
  assert.equal(first.notebook.view().state.role, "idle");
  assert.equal(first.desktop.view().state.role, "idle");
  assert.deepEqual(first.inject.keys, ["16:down", "16:up"]);
  assert.equal(first.capture.stops.length, 1);
  // Idle, it does nothing.
  first.notebook.home();
  first.desktop.home();
  await settle();
  assert.equal(first.capture.stops.length, 1);
  await first.cleanup();
  // On the desktop that is sending, asked from its tray or its page: both sides end as well.
  const second = await pair();
  second.cross();
  await settle();
  second.desktop.home();
  await settle();
  assert.equal(second.desktop.view().state.role, "idle");
  assert.equal(second.notebook.view().state.role, "idle");
  await second.cleanup();
});

test("a computer that does not take keyboard and mouse is never entered", async () => {
  const { desktop, notebook, capture, cross, cleanup } = await pair("off");
  cross();
  await settle();
  assert.equal(desktop.view().state.role, "idle");
  assert.equal(notebook.view().state.role, "idle");
  assert.deepEqual(capture.stops, [{ x: 2559, y: 720 }]);
  await cleanup();
});
