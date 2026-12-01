import assert from "node:assert/strict";
import { test } from "node:test";
import { dictionaries } from "./locale";
import { noPresence, observe, usbDevices, usbKey, usbNotice, usbSettings, type Presence } from "./usbFollow";

test("a USB device is known by vendor and product, whatever port or interface lists it", () => {
  assert.equal(usbKey("USB\\VID_046D&PID_C52B\\5&2A3B4C5D&0&2"), "VID_046D&PID_C52B");
  assert.equal(usbKey("usb\\vid_3434&pid_0281&MI_01\\7&1"), "VID_3434&PID_0281");
  assert.equal(usbKey("USB\\ROOT_HUB30\\4&1"), null);
  assert.equal(usbKey("HID\\VID_046D&PID_C52B\\1"), null);
  assert.equal(usbKey(""), null);
  assert.deepEqual(
    usbDevices([
      { id: "USB\\VID_3434&PID_0281&MI_00\\7&1", name: "" },
      { id: "USB\\VID_3434&PID_0281\\5&9", name: " Teclado " },
      { id: "USB\\ROOT_HUB30\\4&1", name: "Hub" },
      { id: "USB\\VID_046D&PID_C52B\\5&2", name: "Receptor" },
    ]),
    [
      { key: "VID_046D&PID_C52B", name: "Receptor" },
      { key: "VID_3434&PID_0281", name: "Teclado" },
    ],
  );
});

test("settings are kept only in shape, and nothing is followed without a device", () => {
  const device = { key: "VID_3434&PID_0281", name: "Teclado" };
  assert.deepEqual(usbSettings({ enabled: true, device, arrive: "a", leave: null }), { enabled: true, device, arrive: "a", leave: null });
  assert.deepEqual(usbSettings({ enabled: true, device: null, arrive: null, leave: null }), { enabled: false, device: null, arrive: null, leave: null });
  for (const bad of [
    null,
    { enabled: "yes", device, arrive: null, leave: null },
    { enabled: true, device: { key: "VID_34&PID_1", name: "x" }, arrive: null, leave: null },
    { enabled: true, device: { key: "VID_3434&PID_0281", name: "a\u0000" }, arrive: null, leave: null },
    { enabled: true, device, arrive: 5, leave: null },
    { enabled: true, device, arrive: "", leave: null },
    { enabled: true, device, arrive: null },
  ])
    assert.equal(usbSettings(bad), null);
});

test("an arrival or a departure counts once it has held; the first look and a quiet spell only take note", () => {
  const settle = 3000;
  let state: Presence = noPresence;
  const look = (seen: boolean, now: number) => {
    const next = observe(state, seen, now, settle);
    state = next.state;
    return next.change;
  };
  // The first look says where the device is: nothing happened.
  assert.equal(look(true, 0), null);
  assert.equal(state.known, true);
  // Gone for a moment and back (a blink of the USB): nothing.
  assert.equal(look(false, 1000), null);
  assert.equal(look(true, 2000), null);
  assert.equal(state.pending, null);
  // Gone and still gone after the wait: it left, once.
  assert.equal(look(false, 5000), null);
  assert.equal(look(false, 7000), null);
  assert.equal(look(false, 8000), "left");
  assert.equal(look(false, 9000), null);
  // Back for good: it arrived.
  assert.equal(look(true, 10_000), null);
  assert.equal(look(true, 13_000), "arrived");
  // The computer woke: until the quiet spell ends, what is seen is only noted.
  state = { ...state, quietUntil: 30_000 };
  assert.equal(look(false, 20_000), null);
  assert.equal(look(false, 25_000), null);
  assert.equal(state.known, false);
  assert.equal(look(true, 29_000), null);
  // After it, changes count again from where things stand.
  assert.equal(look(false, 31_000), null);
  assert.equal(look(false, 34_000), "left");
});

test("the notice by the clock says where keyboard and mouse are and how the profile went", () => {
  const text = dictionaries["pt-BR"];
  assert.deepEqual(usbNotice(text, "left", { name: "Notebook", confirmed: 3, total: 3 }), { title: "Teclado e mouse em outro computador", body: "Perfil Notebook aplicado." });
  assert.deepEqual(usbNotice(text, "arrived", { name: "Mesa", confirmed: 2, total: 3 }), {
    title: "Teclado e mouse neste computador",
    body: "Perfil Mesa: 2 de 3 confirmados. Clique para ver o que faltou.",
  });
  // A profile with nothing to change still ended well; one the window never started says so.
  assert.equal(usbNotice(text, "arrived", { name: "Mesa", confirmed: 0, total: 0 }).body, "Perfil Mesa aplicado.");
  assert.equal(usbNotice(text, "arrived", { name: "Mesa", confirmed: 0, total: 0, busy: true }).body, "O perfil Mesa não foi aplicado: a janela estava ocupada.");
  assert.equal(usbNotice(dictionaries.en, "left", { name: "Desk", confirmed: 1, total: 1 }).title, "Keyboard and mouse on another computer");
});
