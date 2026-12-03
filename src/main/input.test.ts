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
  /** Windows shows a protected screen (the password prompt, an administrator prompt) and says nothing of the cursor. */
  secure = false;
  /** Windows takes the moves but the cursor stays where it is (an administrator's window in front, a confined cursor). */
  stuck = false;
  screens() {
    return laptop;
  }
  cursor() {
    return this.secure ? null : this.at;
  }
  move(point: Point) {
    if (!this.stuck) this.at = point;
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
async function pair(notebookMode: "receive" | "off" = "receive", pace: { beatMs?: number; deadMs?: number } = {}) {
  const folders = await Promise.all([mkdtemp(join(tmpdir(), "ds-input-a-")), mkdtemp(join(tmpdir(), "ds-input-b-"))]);
  const capture = new TestCapture();
  const inject = new TestInject();
  const homeCalls: number[] = [];
  const shutOuts: string[] = [];
  let online = true;
  // The line between the two: `lost` swallows every message without anyone knowing; `beats` off plays a notebook from
  // before signs of life, which neither answers nor sends them. `present` is the desktop's own screen in front.
  const line = { lost: false, beats: true, present: true, front: { program: "notepad.exe", admin: false as boolean | null } };
  const peer =
    (id: string, name: string, accepts: () => boolean): (() => InputPeer[]) =>
    () => [{ id, name, online, accepts: accepts() }];
  // eslint-disable-next-line prefer-const
  let desktop: InputService, notebook: InputService;
  const hooks = (self: "desktop" | "notebook") => ({
    peers: self === "desktop" ? peer("nb", "Notebook", () => notebook.accepts()) : peer("pc", "Desktop", () => desktop.accepts()),
    send: (_peer: string, message: unknown) => {
      if (!online) return false;
      if (line.lost || (!line.beats && (message as { t: string }).t === "input-beat")) return true;
      queueMicrotask(() => (self === "desktop" ? notebook : desktop).message(self === "desktop" ? "pc" : "nb", message));
      return true;
    },
    screens: () => ({ screens: self === "desktop" ? desk : laptop, portals: [] }),
    follow: () => null,
    homeAccelerator: () => "Ctrl+Alt+Shift+Home",
    bringHome: () => void homeCalls.push(Date.now()),
    shutOut: (name: string) => void shutOuts.push(name),
    present: () => self !== "desktop" || line.present,
    front: () => line.front,
    publish: () => {},
  });
  // A computer on a protected screen is tried again after 150 ms here, not 2 s.
  desktop = new InputService(folders[0]!, capture, new TestInject(), hooks("desktop"), { retryMs: 150, ...pace });
  notebook = new InputService(folders[1]!, new TestCapture(), inject, hooks("notebook"), pace);
  await desktop.start();
  await notebook.start();
  await desktop.update({ mode: "both", neighbors: { nb: "right" } });
  await notebook.update({ mode: notebookMode });
  const cross = () => capture.emit({ k: "cross", crossing: { peer: "nb", entry: { kind: "side", side: "left", ratio: 0.5 }, park: { x: 2559, y: 720 } } });
  return {
    folders,
    desktop,
    notebook,
    capture,
    inject,
    homeCalls,
    shutOuts,
    line,
    cross,
    drop: () => {
      online = false;
      desktop.peerGone("nb");
      notebook.peerGone("pc");
    },
    cleanup: async () => {
      await Promise.all([desktop.close(), notebook.close()]);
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

test("each session goes into the diary on both computers, with how it ended and what Windows did with it", async () => {
  const { folders, desktop, notebook, capture, inject, line, cross, cleanup } = await pair();
  cross();
  await settle();
  capture.emit({ k: "delta", dx: 100, dy: 20 });
  capture.emit({ k: "button", button: "left", down: true });
  capture.emit({ k: "button", button: "left", down: false });
  capture.emit({ k: "key", key: { vk: 0x41, scan: 0x1e, extended: false }, down: true });
  capture.emit({ k: "key", key: { vk: 0x41, scan: 0x1e, extended: false }, down: false });
  capture.emit({ k: "wheel", delta: 120, horizontal: false });
  await settle();
  // An administrator's window comes to the front at the next click, and from then on the cursor does not follow.
  inject.stuck = true;
  line.front = { program: "admin-tool.exe", admin: true };
  capture.emit({ k: "button", button: "left", down: true });
  capture.emit({ k: "button", button: "left", down: false });
  capture.emit({ k: "delta", dx: 10, dy: 0 });
  await settle();
  desktop.home();
  await settle();
  const sent = desktop.view().diary[0]!;
  assert.deepEqual([sent.role, sent.name, sent.end, sent.moves, sent.clicks, sent.keys, sent.wheels, sent.lastHeard], ["sent", "Notebook", "home", 2, 2, 1, 1, null]);
  assert.ok(sent.lastEvent !== null && sent.lastEvent <= sent.ended && sent.started <= sent.lastEvent);
  const received = notebook.view().diary[0]!;
  assert.deepEqual(
    [received.role, received.name, received.end, received.moves, received.clicks, received.keys, received.wheels, received.unfollowed, received.refused, received.front],
    ["received", "Desktop", "ended", 2, 2, 1, 1, 1, 0, { program: "admin-tool.exe", admin: true }],
  );
  // The diary is kept on disk and read back by the next start, newest first.
  await new Promise((resolve) => setTimeout(resolve, 150));
  const quiet = { peers: () => [], send: () => true, screens: () => ({ screens: laptop, portals: [] }), follow: () => null, homeAccelerator: () => null, bringHome() {}, shutOut() {}, publish() {} };
  const again = new InputService(folders[1]!, new TestCapture(), new TestInject(), quiet);
  await again.start();
  assert.deepEqual(again.view().diary, notebook.view().diary);
  again.close();
  await cleanup();
});

test("a program moving the waiting cursor is noted on the computer in use, and each computer hands over only its sessions with the one asking", async () => {
  const { desktop, notebook, capture, line, cross, cleanup } = await pair();
  cross();
  await settle();
  // A game in front of the desktop moves its cursor, then confines it: the session goes on, the diary keeps the count
  // and the program in front when it began.
  line.front = { program: "ragexe.exe", admin: false };
  capture.emit({ k: "delta", dx: 30, dy: 0 });
  capture.emit({ k: "displaced", count: 12, confined: false });
  line.front = { program: "other.exe", admin: false };
  capture.emit({ k: "displaced", count: 5, confined: true });
  await settle();
  assert.equal(desktop.view().state.role, "sending");
  desktop.home();
  await settle();
  const sent = desktop.view().diary[0]!;
  assert.deepEqual([sent.moves, sent.displaced, sent.confined, sent.mover, sent.peer], [1, 17, true, { program: "ragexe.exe", admin: false }, "nb"]);
  const received = notebook.view().diary[0]!;
  // Both accounts carry the same session id: what puts them together on either screen.
  assert.ok(sent.sid && sent.sid === received.sid);
  assert.deepEqual([received.peer, received.displaced, received.mover], ["pc", undefined, undefined]);
  assert.deepEqual(desktop.diaryFor("nb"), [sent]);
  assert.deepEqual(desktop.diaryFor("elsewhere"), []);
  assert.deepEqual(notebook.diaryFor("pc"), [received]);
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

test("a notebook on one of Windows' protected screens gives keyboard and mouse back, says why, and is left alone for a moment", async () => {
  const { desktop, notebook, capture, inject, shutOuts, cross, cleanup } = await pair();
  cross();
  await settle();
  capture.emit({ k: "key", key: { vk: 0x10, scan: 0x2a, extended: false }, down: true });
  capture.emit({ k: "button", button: "left", down: true });
  await settle();
  assert.equal(notebook.view().state.role, "receiving");
  // The click brought the password prompt: Windows no longer says where the cursor is, and takes nothing played.
  inject.secure = true;
  capture.emit({ k: "delta", dx: 40, dy: 0 });
  await settle();
  assert.equal(notebook.view().state.role, "idle");
  assert.equal(desktop.view().state.role, "idle");
  // The cursor is back where it waited on the desktop, not at an edge worked out from a cursor nobody could read.
  assert.deepEqual(capture.stops, [{ x: 2559, y: 720 }]);
  assert.deepEqual(desktop.view().last && { role: desktop.view().last!.role, secure: desktop.view().last!.secure }, { role: "sent", secure: true });
  assert.deepEqual(notebook.view().last && { role: notebook.view().last!.role, secure: notebook.view().last!.secure }, { role: "received", secure: true });
  // What was held is let go all the same, and the owner is told once.
  assert.deepEqual(inject.keys, ["16:down", "16:up"]);
  assert.deepEqual(inject.buttons, ["left:down", "left:up"]);
  assert.deepEqual(shutOuts, ["Notebook"]);
  // Pushing against the edge at once asks nothing of the notebook: the cursor just stays.
  cross();
  await settle();
  assert.equal(desktop.view().state.role, "idle");
  assert.equal(capture.stops.length, 2);
  // A little later it is asked again; still on that screen, it refuses, and the owner is not told a second time.
  await new Promise((resolve) => setTimeout(resolve, 170));
  cross();
  await settle();
  assert.equal(desktop.view().state.role, "idle");
  assert.equal(notebook.view().state.role, "idle");
  assert.equal(desktop.view().last?.secure, true);
  assert.equal(capture.stops.length, 3);
  assert.deepEqual(shutOuts, ["Notebook"]);
  // Unlocked, it takes keyboard and mouse again, and an ordinary return carries no such mark.
  inject.secure = false;
  await new Promise((resolve) => setTimeout(resolve, 170));
  cross();
  await settle();
  assert.equal(desktop.view().state.role, "sending");
  assert.equal(notebook.view().state.role, "receiving");
  capture.emit({ k: "delta", dx: -500, dy: 0 });
  await settle();
  assert.equal(desktop.view().state.role, "idle");
  assert.equal(desktop.view().last?.secure, undefined);
  assert.equal(notebook.view().last?.secure, undefined);
  await cleanup();
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const quick = { beatMs: 30, deadMs: 120 };
const ctrl = { vk: 0xa2, scan: 0x1d, extended: false };

test("the computer in use ends its session when its own screen goes behind a protected one, or when it locks", async () => {
  const { desktop, notebook, capture, inject, line, cross, cleanup } = await pair("receive", quick);
  cross();
  await settle();
  capture.emit({ k: "key", key: ctrl, down: true });
  await settle();
  assert.equal(notebook.view().state.role, "receiving");
  // Ctrl+Alt+Del or an administrator prompt on the desktop: its hooks see nothing there, the release of Ctrl included.
  line.present = false;
  await wait(80);
  assert.equal(desktop.view().state.role, "idle");
  assert.equal(notebook.view().state.role, "idle");
  assert.deepEqual(inject.keys, ["162:down", "162:up"]);
  assert.deepEqual(capture.stops, [{ x: 2559, y: 720 }]);
  // Locked while sending: Windows says so at once.
  line.present = true;
  cross();
  await settle();
  capture.emit({ k: "key", key: ctrl, down: true });
  await settle();
  desktop.away();
  await settle();
  assert.equal(desktop.view().state.role, "idle");
  assert.equal(notebook.view().state.role, "idle");
  assert.deepEqual(inject.keys, ["162:down", "162:up", "162:down", "162:up"]);
  // Idle, locking ends nothing.
  desktop.away();
  notebook.away();
  assert.equal(capture.stops.length, 2);
  await cleanup();
});

test("a computer that falls silent in the middle of a session is given up on both sides within a few signs of life", async () => {
  const { desktop, notebook, capture, inject, line, cross, cleanup } = await pair("receive", quick);
  cross();
  await settle();
  capture.emit({ k: "key", key: ctrl, down: true });
  // Signs of life go and come back for a while, and are not counted as what was typed.
  await wait(100);
  assert.equal(desktop.view().state.role, "sending");
  assert.equal(notebook.view().state.role, "receiving");
  // The line dies without closing: nothing arrives on either side any more.
  line.lost = true;
  await wait(260);
  assert.equal(desktop.view().state.role, "idle");
  assert.equal(notebook.view().state.role, "idle");
  assert.deepEqual(inject.keys, ["162:down", "162:up"]);
  assert.equal(notebook.view().last?.events, 1);
  assert.deepEqual(capture.stops, [{ x: 2559, y: 720 }]);
  await cleanup();
});

test("a paired computer from before signs of life is never judged by them", async () => {
  const { desktop, notebook, capture, inject, line, cross, cleanup } = await pair("receive", quick);
  line.beats = false;
  cross();
  await settle();
  await wait(260);
  // Quiet for longer than the limit, and the session goes on.
  assert.equal(desktop.view().state.role, "sending");
  assert.equal(notebook.view().state.role, "receiving");
  capture.emit({ k: "delta", dx: 30, dy: 0 });
  await settle();
  assert.deepEqual(inject.at, { x: 30, y: 540 });
  await cleanup();
});

test("the cursor is not handed back while a button is held on the computer that receives", async () => {
  const { desktop, notebook, capture, inject, cross, cleanup } = await pair();
  cross();
  await settle();
  capture.emit({ k: "delta", dx: 200, dy: 0 });
  capture.emit({ k: "button", button: "left", down: true });
  // A drag pushed past the edge it came in by: the cursor stops at the edge and the button stays down.
  capture.emit({ k: "delta", dx: -600, dy: 15 });
  await settle();
  assert.equal(desktop.view().state.role, "sending");
  assert.equal(notebook.view().state.role, "receiving");
  assert.deepEqual(inject.at, { x: 0, y: 555 });
  assert.deepEqual(inject.buttons, ["left:down"]);
  // Released, the next push goes back.
  capture.emit({ k: "button", button: "left", down: false });
  capture.emit({ k: "delta", dx: -5, dy: 0 });
  await settle();
  assert.equal(desktop.view().state.role, "idle");
  assert.equal(notebook.view().state.role, "idle");
  assert.deepEqual(inject.buttons, ["left:down", "left:up"]);
  await cleanup();
});
