import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { UsbFollow } from "./usbFollow";
import type { UsbDevice, UsbView } from "../shared/usbFollow";

const keyboard: UsbDevice = { key: "VID_1A2B&PID_0001", name: "Teclado" };
const mouse: UsbDevice = { key: "VID_1A2B&PID_0002", name: "Mouse" };
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const pace = { pollMs: 20, settleMs: 60, wakeMs: 200 };

async function follower() {
  const folder = await mkdtemp(join(tmpdir(), "ds-usb-"));
  // What is plugged in: null plays a look that failed.
  const desk: { plugged: UsbDevice[] | null } = { plugged: [keyboard, mouse] };
  const ran: string[] = [];
  let view: UsbView | null = null;
  const make = () =>
    new UsbFollow(
      folder,
      { list: async () => desk.plugged, close: () => {} },
      {
        profiles: () => [
          { id: "here", name: "Tudo no desktop" },
          { id: "there", name: "Tudo no notebook" },
        ],
        run: (id) => {
          ran.push(id);
          return id !== "there" || ran.length < 99;
        },
        publish: (next) => (view = next),
      },
      pace,
    );
  const usb = make();
  await usb.start();
  return { usb, make, desk, ran, folder, view: () => view!, cleanup: () => rm(folder, { recursive: true, force: true }) };
}

test("the chosen device leaving and arriving for good applies its profile once each, and nothing else does", async () => {
  const { usb, desk, ran, view, cleanup } = await follower();
  assert.equal(view().settings.enabled, false);
  assert.deepEqual(await usb.devices(), [keyboard, mouse]);
  await usb.update({ device: keyboard, arrive: "here", leave: "there", enabled: true });
  await wait(100);
  // Plugged in when following began: where it is was noted, nothing was applied.
  assert.equal(view().present, true);
  assert.deepEqual(ran, []);
  // A blink of the USB: gone for less than the wait.
  desk.plugged = [mouse];
  await wait(30);
  desk.plugged = [keyboard, mouse];
  await wait(120);
  assert.deepEqual(ran, []);
  // The switch was pressed: the keyboard is gone and stays gone.
  desk.plugged = [mouse];
  await wait(160);
  assert.deepEqual(ran, ["there"]);
  assert.equal(view().present, false);
  assert.deepEqual({ way: view().last!.way, profile: view().last!.profile, ran: view().last!.ran }, { way: "left", profile: "Tudo no notebook", ran: true });
  // A look that fails says nothing: the device is not taken as back.
  desk.plugged = null;
  await wait(120);
  assert.equal(view().available, false);
  assert.deepEqual(ran, ["there"]);
  // Pressed again: it comes back.
  desk.plugged = [keyboard, mouse];
  await wait(160);
  assert.deepEqual(ran, ["there", "here"]);
  assert.equal(view().last!.way, "arrived");
  assert.equal(view().available, true);
  usb.close();
  usb.close();
  await cleanup();
});

test("waking, a removed profile, turning it off and starting again apply nothing by themselves", async () => {
  const { usb, make, desk, ran, folder, view, cleanup } = await follower();
  await usb.update({ device: keyboard, arrive: "gone", leave: null, enabled: true });
  await wait(60);
  // The computer wakes and its devices come back one by one: noted, not acted on.
  usb.woke();
  desk.plugged = [mouse];
  await wait(120);
  assert.equal(view().present, false);
  assert.deepEqual(ran, []);
  // After the quiet spell the keyboard arrives; its profile no longer exists, and leaving has none: both are only told.
  await wait(120);
  desk.plugged = [keyboard, mouse];
  await wait(160);
  assert.deepEqual({ way: view().last!.way, profile: view().last!.profile, ran: view().last!.ran }, { way: "arrived", profile: null, ran: false });
  desk.plugged = [mouse];
  await wait(160);
  assert.equal(view().last!.way, "left");
  assert.deepEqual(ran, []);
  // Turned off, nothing is looked at; what was chosen stays saved.
  await usb.update({ enabled: false });
  assert.equal(view().present, null);
  desk.plugged = [keyboard, mouse];
  await wait(120);
  assert.equal(view().last!.way, "left");
  assert.equal(JSON.parse(await readFile(join(folder, "usb.json"), "utf8")).device.key, keyboard.key);
  await assert.rejects(usb.update({ device: { key: "x", name: "y" } }), /Invalid USB settings/);
  usb.close();
  // Opened again with following on and the keyboard plugged in: where it is is noted, and nothing is applied.
  await make().update({ enabled: true, arrive: "here" });
  const again = make();
  await again.start();
  await wait(120);
  assert.deepEqual(ran, []);
  again.close();
  await cleanup();
});

test("a DeskHop board on the USB is noticed, whether anything is followed or not", async () => {
  const { usb, desk, view, cleanup } = await follower();
  assert.equal(view().deskhop, false);
  desk.plugged = [keyboard, { key: "VID_1209&PID_C000", name: "DeskHop Switch" }];
  await usb.devices();
  assert.equal(view().deskhop, true);
  assert.equal(view().present, null);
  usb.close();
  await cleanup();
});
