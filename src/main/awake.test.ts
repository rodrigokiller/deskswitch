import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AwakeService, type AwakeSystem } from "./awake";
import { untilIn, type AwakeView } from "../shared/awake";

function fakeSystem() {
  const held: boolean[] = [];
  let released = 0;
  const system: AwakeSystem = {
    hold(display) {
      held.push(display);
      return () => released++;
    },
    power: () => ({ battery: false, ac: true, percent: null }),
    running: async () => ["obs64.exe"],
  };
  return { system, held, released: () => released };
}
const hooks = (views: AwakeView[] = []) => ({
  onScreen: async () => null,
  thisName: () => null,
  computers: async () => ["Desktop"],
  readInputs: async () => {},
  publish: (view: AwakeView) => views.push(view),
});

test("holds one power request while on, swaps it when the screen choice changes, and releases it on close", async () => {
  const folder = await mkdtemp(join(tmpdir(), "deskswitch-awake-"));
  const fake = fakeSystem();
  const views: AwakeView[] = [];
  const awake = new AwakeService(folder, fake.system, hooks(views));
  try {
    await awake.start();
    assert.deepEqual(fake.held, []);
    await awake.setManual({ mode: "on" });
    assert.deepEqual(fake.held, [true]);
    await awake.update({ display: false });
    assert.deepEqual(fake.held, [true, false]);
    assert.equal(fake.released(), 1);
    await awake.setManual({ mode: "off" });
    assert.equal(fake.released(), 2);
    await awake.update({ whilePrograms: true, programs: ["OBS64.exe"] });
    assert.equal(awake.view().state.program, "obs64.exe");
    assert.equal(fake.held.length, 3);
    assert.equal(views.at(-1)?.state.active, true);
    await assert.rejects(awake.update({ programs: ["../x.exe"] }));
    awake.close();
    awake.close();
    assert.equal(fake.released(), 3);
    assert.deepEqual(JSON.parse(await readFile(join(folder, "awake.json"), "utf8")).programs, ["obs64.exe"]);
  } finally {
    awake.close();
    await rm(folder, { recursive: true, force: true });
  }
});

test("a timed session ends by itself and is saved as off; a damaged file is read as defaults and left alone", async () => {
  const folder = await mkdtemp(join(tmpdir(), "deskswitch-awake-"));
  const fake = fakeSystem();
  const awake = new AwakeService(folder, fake.system, hooks());
  try {
    await awake.start();
    await awake.setManual(untilIn(Date.now(), 0.002));
    assert.equal(awake.view().state.active, true);
    await new Promise((resolve) => setTimeout(resolve, 400));
    assert.equal(awake.view().state.active, false);
    assert.equal(fake.released(), 1);
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepEqual(JSON.parse(await readFile(join(folder, "awake.json"), "utf8")).manual, { mode: "off" });
    awake.close();
    await writeFile(join(folder, "awake.json"), "{broken", "utf8");
    const again = new AwakeService(folder, fake.system, hooks());
    await again.start();
    assert.equal(again.view().settings.manual.mode, "off");
    again.close();
    assert.equal(await readFile(join(folder, "awake.json"), "utf8"), "{broken");
  } finally {
    awake.close();
    await rm(folder, { recursive: true, force: true });
  }
});

test("a change made while a check runs gets its own pass, with the new settings", async () => {
  const folder = await mkdtemp(join(tmpdir(), "deskswitch-awake-"));
  const held: boolean[] = [];
  let slow = false;
  const system: AwakeSystem = {
    hold: (display) => {
      held.push(display);
      return () => {};
    },
    power: () => ({ battery: false, ac: true, percent: null }),
    running: () => new Promise((resolve) => setTimeout(() => resolve([]), slow ? 150 : 0)),
  };
  const awake = new AwakeService(folder, system, hooks());
  try {
    await awake.start();
    await awake.update({ whilePrograms: true, programs: ["obs64.exe"] });
    slow = true;
    const running = awake.check();
    const view = await awake.setManual({ mode: "on" });
    await running;
    assert.equal(view.state.active, true);
    assert.deepEqual(held, [true]);
  } finally {
    awake.close();
    await rm(folder, { recursive: true, force: true });
  }
});
