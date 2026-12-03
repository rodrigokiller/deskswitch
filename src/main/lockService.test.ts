import assert from "node:assert/strict";
import { test } from "node:test";
import { lockServiceVersion, type LockEvent, type LockServiceState, type LockServiceView } from "../shared/lockService";
import type { KeyStroke, MouseButton, Point, ScreenRect } from "../shared/input";
import type { InjectSystem } from "./input";
import { LockAwareInject, LockService, type LockAnswer, type LockLink, type LockSystem } from "./lockService";

const pace = { pollMs: 5, installMs: 80, removalMs: 60, uninstallMs: 80, connectMs: 5, connectTries: 6, needMs: 0 };
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class TestSystem implements LockSystem {
  available = true;
  state: LockServiceState = "absent";
  version: string | null = null;
  installs = 0;
  removals = 0;
  uninstalls = 0;
  /** What an administrator answers (a number: the Windows error the service's program ended with), and whether the
   * service obeys a request to remove itself. */
  answer: LockAnswer = "ok";
  obeys = true;
  /** The helper answers from this attempt on (0: never). */
  helperAt = 0;
  attempts = 0;
  closes = 0;
  drop: (() => void) | null = null;
  status() {
    return { state: this.state, version: this.version };
  }
  async install() {
    this.installs++;
    if (this.answer === "ok") {
      this.state = "running";
      this.version = lockServiceVersion;
    }
    return this.answer;
  }
  askRemoval() {
    this.removals++;
    if (this.obeys) this.state = "absent";
  }
  async uninstall() {
    this.uninstalls++;
    if (this.answer === "ok") this.state = "absent";
    return this.answer;
  }
  async connect(): Promise<LockLink | null> {
    this.attempts++;
    if (!this.helperAt || this.attempts < this.helperAt) return null;
    return {
      send: () => true,
      close: () => void this.closes++,
      onClose: (callback) => {
        this.drop = callback;
      },
    };
  }
}

test("turning the option on installs the service and off removes it, with what went wrong said plainly", async () => {
  const system = new TestSystem();
  const views: LockServiceView[] = [];
  const service = new LockService(system, (view) => views.push(view), pace);
  assert.equal(service.view().state, "absent");
  const installed = await service.install();
  assert.deepEqual(
    { state: installed.state, version: installed.version, busy: installed.busy, problem: installed.problem },
    { state: "running", version: lockServiceVersion, busy: null, problem: null },
  );
  assert.deepEqual(
    views.map((view) => view.busy),
    ["installing", null],
  );
  // Removing asks the service itself: no administrator is involved.
  const removed = await service.remove();
  assert.equal(removed.state, "absent");
  assert.deepEqual([system.removals, system.uninstalls], [1, 0]);
  // An administrator who refuses changes nothing, and the page hears it.
  system.answer = "declined";
  const declined = await service.install();
  assert.deepEqual([declined.state, declined.problem], ["absent", "declined"]);
  // A service that does not answer the request is removed by an administrator; refused, it stays and the page says so.
  system.state = "stopped";
  system.obeys = false;
  const stayed = await service.remove();
  assert.deepEqual([stayed.state, stayed.problem, system.uninstalls], ["stopped", "declined", 1]);
  system.answer = "ok";
  const gone = await service.remove();
  assert.deepEqual([gone.state, gone.problem, system.uninstalls], ["absent", null, 2]);
  // A build that cannot install it (a development run) asks nobody.
  system.available = false;
  system.installs = 0;
  await service.install();
  assert.equal(system.installs, 0);
  service.close();
});

test("a service file taken away right after the copy, or another Windows error, is said with its reason", async () => {
  const system = new TestSystem();
  const service = new LockService(system, () => {}, pace);
  // The service's program undid everything and ended with 2: its file was gone before it could start.
  system.answer = 2;
  const removed = await service.install();
  assert.deepEqual([removed.state, removed.problem, removed.code], ["absent", "removed", 2]);
  system.answer = 1060;
  const failed = await service.install();
  assert.deepEqual([failed.state, failed.problem, failed.code], ["absent", "failed", 1060]);
  // The next request starts clean.
  system.answer = "ok";
  const installed = await service.install();
  assert.deepEqual([installed.state, installed.problem, installed.code], ["running", null, null]);
  service.close();
});

test("an older service is replaced by installing over it", async () => {
  const system = new TestSystem();
  system.state = "running";
  system.version = "0.9.0";
  const service = new LockService(system, () => {}, pace);
  assert.equal(service.view().outdated, true);
  const view = await service.install();
  assert.deepEqual([view.outdated, view.version, system.installs], [false, lockServiceVersion, 1]);
  service.close();
});

test("locked, the app reaches for the helper until it answers, and lets go when unlocked", async () => {
  const system = new TestSystem();
  const service = new LockService(system, () => {}, pace);
  // Without the service nobody is asked.
  service.locked();
  await pause(30);
  assert.equal(system.attempts, 0);
  service.unlocked();
  system.state = "running";
  system.helperAt = 3;
  service.locked();
  await pause(60);
  assert.equal(system.attempts, 3);
  assert.ok(service.link());
  // The helper went away while still locked: the app reaches again.
  system.helperAt = 4;
  system.drop!();
  await pause(40);
  assert.ok(service.link());
  service.unlocked();
  assert.equal(service.link(), null);
  assert.equal(system.closes, 1);
  // A protected screen that is not the lock: a few tries, then the app stops supposing a lock.
  system.helperAt = 0;
  system.attempts = 0;
  service.need();
  await pause(60);
  assert.equal(system.attempts, 3);
  assert.equal(service.link(), null);
  service.close();
});

class TestNative implements InjectSystem {
  at: Point | null = { x: 700, y: 400 };
  played: string[] = [];
  screens(): ScreenRect[] {
    return [{ id: "panel", x: 0, y: 0, width: 1920, height: 1080 }];
  }
  cursor() {
    return this.at;
  }
  move(point: Point) {
    this.played.push(`move ${point.x},${point.y}`);
  }
  button(button: MouseButton, down: boolean) {
    this.played.push(`button ${button} ${down}`);
  }
  wheel(delta: number) {
    this.played.push(`wheel ${delta}`);
  }
  key(key: KeyStroke, down: boolean) {
    this.played.push(`key ${key.vk} ${down}`);
  }
}

test("on the password screen the helper plays what the app cannot, from where the cursor was last known", () => {
  const native = new TestNative();
  const sent: LockEvent[] = [];
  let line: LockLink | null = null;
  let needs = 0;
  const inject = new LockAwareInject(native, { link: () => line, need: () => void needs++ }, (point) => ({ nx: point.x * 10, ny: point.y * 10 }));
  const a: KeyStroke = { vk: 0x41, scan: 0x1e, extended: false };
  // An ordinary screen: played here, as always.
  assert.deepEqual(inject.cursor(), { x: 700, y: 400 });
  inject.move({ x: 710, y: 400 });
  inject.key(a, true);
  assert.deepEqual(native.played, ["move 710,400", "key 65 true"]);
  // The password screen without the service: the cursor is unknown, and the app is told to look for the helper.
  native.at = null;
  assert.equal(inject.cursor(), null);
  assert.equal(needs, 1);
  // With the helper on the line the session goes on from the last known place, and everything goes through it.
  line = {
    send: (event) => {
      sent.push(event);
      return true;
    },
    close: () => {},
    onClose: () => {},
  };
  assert.deepEqual(inject.cursor(), { x: 710, y: 400 });
  inject.move({ x: 720, y: 410 });
  inject.button("left", true);
  inject.wheel(-120, false);
  inject.key(a, false);
  assert.deepEqual(inject.cursor(), { x: 720, y: 410 });
  assert.deepEqual(sent, [
    { k: "move", nx: 7200, ny: 4100 },
    { k: "button", button: "left", down: true },
    { k: "wheel", delta: -120, horizontal: false },
    { k: "key", key: a, down: false },
  ]);
  assert.equal(native.played.length, 2);
  // Unlocked: Windows answers again and the app plays by itself.
  native.at = { x: 5, y: 6 };
  assert.deepEqual(inject.cursor(), { x: 5, y: 6 });
  inject.button("left", false);
  assert.equal(native.played.at(-1), "button left false");
  assert.equal(sent.length, 4);
});
