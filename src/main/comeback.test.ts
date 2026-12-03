import assert from "node:assert/strict";
import { test } from "node:test";
import { ComebackService, type ComebackHooks } from "./comeback";
import type { ComebackMode, ComebackView } from "../shared/comeback";

// A desk of two monitors: the ASUS on DisplayPort (15) and the Samsung on USB-C (27). The ASUS hops to HDMI (17) by
// itself while the owner is away.
function desk(mode: ComebackMode) {
  const inputs = new Map([
    ["asus", 15],
    ["samsung", 27],
  ]);
  let idle = 0;
  const views: ComebackView[] = [];
  const notices: ComebackView[] = [];
  const switches: string[] = [];
  const asked = new Set<string>();
  const hooks: ComebackHooks = {
    mode: () => mode,
    known: () => [
      { id: "asus", name: "VG27A", input: 15 },
      { id: "samsung", name: "S27A600U", input: 27 },
    ],
    read: async (id) => inputs.get(id) ?? null,
    asked: (screen) => asked.has(screen.id),
    home: async () => new Map([["samsung", 27]]),
    switch: async (id, _name, input) => {
      switches.push(`${id}:${input}`);
      inputs.set(id, input);
      return "switchConfirmed";
    },
    busy: () => false,
    publish: (view) => views.push(view),
    notify: (view) => notices.push(view),
  };
  const service = new ComebackService({ idleSeconds: () => idle, watch: () => () => {} }, hooks, { tickMs: 1_000_000, settleMs: 1, retryMs: 1, attempts: 2 });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
  const away = async (seconds: number) => {
    idle = 60;
    service.tick();
    await settle();
    idle = seconds;
    service.tick();
    await settle();
  };
  const back = async () => {
    idle = 1;
    service.tick();
    await settle();
  };
  return { service, inputs, views, notices, switches, asked, away, back, settle };
}

test("coming back after a while says which monitor moved by itself, and brings it back on request", async () => {
  const { service, inputs, notices, switches, away, back } = desk("notify");
  await away(600);
  inputs.set("asus", 17);
  await back();
  assert.equal(service.view().stage, "found");
  assert.deepEqual(service.view().changes, [{ id: "asus", name: "VG27A", from: 15, to: 17 }]);
  assert.equal(notices.length, 1);
  assert.deepEqual(switches, []);
  await service.restore();
  assert.deepEqual(switches, ["asus:15"]);
  assert.equal(service.view().stage, "done");
  assert.equal(service.view().changes[0]?.status, "switchConfirmed");
  service.close();
  service.close();
});

test("restore mode switches back by itself; a short pause, an asked switch or off mode change nothing", async () => {
  const restore = desk("restore");
  await restore.away(600);
  restore.inputs.set("asus", 17);
  await restore.back();
  assert.deepEqual(restore.switches, ["asus:15"]);
  assert.equal(restore.service.view().stage, "done");

  const short = desk("restore");
  await short.away(90);
  short.inputs.set("asus", 17);
  await short.back();
  assert.deepEqual(short.switches, []);

  const asked = desk("restore");
  await asked.away(600);
  asked.inputs.set("asus", 17);
  asked.asked.add("asus");
  await asked.back();
  assert.deepEqual(asked.switches, []);
  assert.equal(asked.service.view().stage, "idle");

  const off = desk("off");
  await off.away(600);
  off.inputs.set("asus", 17);
  await off.back();
  assert.deepEqual([off.switches, off.notices.length], [[], 0]);
});

test("bringing the screens home uses the input named after this computer, then what the owner left", async () => {
  const { service, inputs, switches, away } = desk("notify");
  await away(600);
  inputs.set("asus", 17);
  inputs.set("samsung", 15);
  await service.bringHome();
  assert.deepEqual(switches.sort(), ["asus:15", "samsung:27"]);
  assert.equal(service.view().requested, true);
  assert.equal(service.view().changes.length, 2);
});

test("bringing the screens home switches every monitor at once, and the result keeps their order", async () => {
  const { service, inputs, away } = desk("notify");
  await away(600);
  inputs.set("asus", 17);
  inputs.set("samsung", 15);
  // Each switch waits for a release from the test: the second can only start if the first is not awaited first.
  const started: string[] = [];
  const release: (() => void)[] = [];
  const hooks = (service as unknown as { hooks: ComebackHooks }).hooks;
  hooks.switch = (id) => {
    started.push(id);
    return new Promise((resolve) => release.push(() => resolve(id === "asus" ? "switchConfirmed" : "sentUnconfirmed")));
  };
  const done = service.bringHome();
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.deepEqual(started, ["asus", "samsung"]);
  assert.equal(service.view().stage, "restoring");
  release[1]!();
  release[0]!();
  await done;
  assert.deepEqual(
    service.view().changes.map((change) => [change.id, change.status]),
    [
      ["asus", "switchConfirmed"],
      ["samsung", "sentUnconfirmed"],
    ],
  );
});
