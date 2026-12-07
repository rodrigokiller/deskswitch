import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HeldInput,
  acceleratorKeys,
  backSide,
  clampToDesktop,
  crossing,
  entryPoint,
  followTarget,
  heldBefore,
  inputMessage,
  inputSettings,
  peerWay,
  matchesAccelerator,
  remoteMove,
  returnPoint,
  rivalsRunning,
  type Portal,
  type ScreenRect,
} from "./input";

// The owner's desk: the Samsung in portrait on the left, the ASUS in the middle (main), the Iiyama on the right.
const samsung: ScreenRect = { id: "samsung", physical: "SAM7173:HNMX", x: -1440, y: -500, width: 1440, height: 2560 };
const asus: ScreenRect = { id: "asus", physical: "AUS:VG27", x: 0, y: 0, width: 2560, height: 1440 };
const iiyama: ScreenRect = { id: "iiyama", physical: "IVM:PL27", x: 2560, y: 180, width: 1920, height: 1080 };
const desk = [samsung, asus, iiyama];
// The notebook: its own screen, and the same Samsung on USB-C to its right.
const panel: ScreenRect = { id: "panel", x: 0, y: 0, width: 1920, height: 1080 };
const samsungThere: ScreenRect = { id: "samsung-usbc", physical: "SAM7173:HNMX", x: 1920, y: -700, width: 1440, height: 2560 };
const notebook = [panel, samsungThere];

test("moving onto a screen that shows the notebook hands over at the same place of that monitor", () => {
  const portals: Portal[] = [{ screen: samsung, peer: "nb" }];
  const crossed = crossing(desk, portals, [], { x: 3, y: 700 }, { x: -2, y: 700 });
  assert.equal(crossed?.peer, "nb");
  assert.deepEqual(crossed?.park, { x: 3, y: 700 });
  assert.equal(crossed?.entry.kind, "screen");
  // The same monitor on the notebook: same share of its width and height.
  const at = entryPoint(notebook, crossed!.entry);
  assert.equal(at.x, 1920 + Math.round(((1440 - 2) / 1440) * 1440));
  assert.equal(at.y, -700 + Math.round((1200 / 2560) * 2560));
  // Within the ASUS, or with no portal, nothing happens.
  assert.equal(crossing(desk, portals, [], { x: 100, y: 100 }, { x: 90, y: 100 }), null);
  assert.equal(crossing(desk, [], [], { x: 3, y: 700 }, { x: -2, y: 700 }), null);
  // A monitor the notebook does not see: through the edge it was entered by.
  const elsewhere = entryPoint([panel], crossed!.entry);
  assert.equal(elsewhere.x, 1919);
});

test("pushing past an outer edge reaches the computer placed on that side, and it gives the cursor back there", () => {
  const neighbors = [{ peer: "nb", side: "right" as const }];
  // The Iiyama's right edge is the desk's: pushing past it crosses; moving within it does not.
  assert.equal(crossing(desk, [], neighbors, { x: 4470, y: 600 }, { x: 4475, y: 600 }), null);
  const crossed = crossing(desk, [], neighbors, { x: 4479, y: 600 }, { x: 4484, y: 600 });
  assert.equal(crossed?.peer, "nb");
  assert.deepEqual(crossed?.entry, { kind: "side", side: "left", ratio: (600 + 500) / 2559 });
  // Pushing past the left edge goes nowhere: nobody sits there.
  assert.equal(crossing(desk, [], neighbors, { x: -1440, y: 0 }, { x: -1445, y: 0 }), null);
  // On the notebook the cursor appears on its left edge and returns when pushed past it.
  const start = entryPoint(notebook, crossed!.entry);
  assert.equal(start.x, 0);
  assert.deepEqual(remoteMove(notebook, start, 200, 10, backSide(crossed!.entry)), { to: { x: 200, y: start.y + 10 } });
  const back = remoteMove(notebook, { x: 5, y: 500 }, -30, 0, "left");
  assert.ok("leave" in back);
  const home = returnPoint(desk, [], crossed!, "leave" in back ? back.leave.ratio : 0);
  assert.equal(home.x, 4479);
  // Down past the bottom of the notebook's screen is not going back left, even though the Samsung sits beside it.
  assert.deepEqual(remoteMove(notebook, { x: 1900, y: 1000 }, 0, 500, "left"), { to: { x: 1920, y: 1500 } });
  // From the Samsung there, left leads into the notebook's screen, not back home.
  assert.deepEqual(remoteMove(notebook, { x: 1925, y: 500 }, -30, 0, "left"), { to: { x: 1895, y: 500 } });
  assert.ok("leave" in remoteMove(notebook, { x: 1925, y: 1500 }, -30, 0, "left"));
});

test("a gap between screens holds the cursor on the nearest screen", () => {
  assert.deepEqual(clampToDesktop(desk, { x: 3000, y: 50 }), { x: 3000, y: 180 });
  assert.deepEqual(clampToDesktop(desk, { x: -2000, y: 3000 }), { x: -1440, y: 2059 });
});

test("following the screens: the computer every screen shows, never when one still shows this computer", () => {
  const peers = [
    { id: "nb", name: "Notebook", online: true, accepts: true },
    { id: "work", name: "Trabalho", online: true, accepts: true },
  ];
  assert.equal(followTarget(["Notebook", "Notebook", undefined], "Desktop", peers), "nb");
  // A confirmed input with no name might be this computer: nothing follows.
  assert.equal(followTarget(["Notebook", "Notebook", null], "Desktop", peers), null);
  assert.equal(followTarget(["Notebook", "Desktop"], "Desktop", peers), null);
  assert.equal(followTarget([undefined, undefined], "Desktop", peers), null);
  assert.equal(followTarget(["Notebook", "Trabalho"], "Desktop", peers), null);
  assert.equal(followTarget(["Notebook", "Notebook", "Trabalho"], "Desktop", peers), "nb");
  assert.equal(followTarget(["Notebook"], "Desktop", [{ ...peers[0]!, accepts: false }]), null);
  assert.deepEqual(entryPoint(notebook, { kind: "follow" }), { x: 960, y: 540 });
  assert.equal(backSide({ kind: "follow" }), null);
});

test("messages from a paired computer are checked field by field", () => {
  assert.deepEqual(inputMessage({ t: "input-move", sid: "s1", dx: 3.4, dy: -2 }), { t: "input-move", sid: "s1", dx: 3, dy: -2 });
  assert.deepEqual(inputMessage({ t: "input-key", sid: "s1", key: { vk: 0x41, scan: 0x1e, extended: false }, down: true }), {
    t: "input-key",
    sid: "s1",
    key: { vk: 0x41, scan: 0x1e, extended: false },
    down: true,
  });
  assert.equal(inputMessage({ t: "input-enter", sid: "s1", entry: { kind: "screen", side: "left", ratio: 0.5, physical: "X", rx: 0.2, ry: 1.2 } }), null);
  for (const broken of [
    { t: "input-move", sid: "s1", dx: Infinity, dy: 0 },
    { t: "input-move", sid: "../x", dx: 1, dy: 0 },
    { t: "input-key", sid: "s1", key: { vk: 0, scan: 1, extended: false }, down: true },
    { t: "input-button", sid: "s1", button: "back", down: true },
    { t: "input-wheel", sid: "s1", delta: 99_999, horizontal: false },
    { t: "input-leave", sid: "s1", ratio: 2 },
    { t: "input-unknown", sid: "s1" },
    null,
  ])
    assert.equal(inputMessage(broken), null, JSON.stringify(broken));
});

test("a session that ends releases every key and button still down", () => {
  const held = new HeldInput();
  held.key({ vk: 0x10, scan: 0x2a, extended: false }, true);
  held.key({ vk: 0x41, scan: 0x1e, extended: false }, true);
  held.key({ vk: 0x41, scan: 0x1e, extended: false }, false);
  held.button("left", true);
  assert.equal(held.size, 2);
  assert.deepEqual(held.drain(), { keys: [{ vk: 0x10, scan: 0x2a, extended: false }], buttons: ["left"] });
  assert.equal(held.size, 0);
});

test("the way home is recognized among the keys being sent, with exactly its modifiers", () => {
  const combo = acceleratorKeys("Ctrl+Alt+Shift+Home");
  assert.deepEqual(combo, { vk: 0x24, modifiers: ["Ctrl", "Alt", "Shift"] });
  assert.ok(matchesAccelerator(combo, 0x24, new Set([0xa2, 0xa4, 0xa0])));
  assert.equal(matchesAccelerator(combo, 0x24, new Set([0xa2, 0xa4])), false);
  assert.equal(matchesAccelerator(combo, 0x24, new Set([0xa2, 0xa4, 0xa0, 0x5b])), false);
  assert.deepEqual(acceleratorKeys("Ctrl+F12"), { vk: 0x7b, modifiers: ["Ctrl"] });
  assert.equal(acceleratorKeys(null), null);
  assert.ok(inputSettings({ mode: "both", neighbors: { nb: "right" }, follow: true }));
  assert.equal(inputSettings({ mode: "both", neighbors: { nb: "behind" }, follow: true }), null);
});

test("the settings page says how the cursor reaches a paired computer, or what is missing", () => {
  const note = { id: "p1", name: "Notebook" };
  const named = (listed: boolean) => [{ computer: "notebook", listed }];
  assert.deepEqual(peerWay(note, [{ peer: "p1" }], {}, named(true)), { screen: true, side: null, issue: null });
  assert.deepEqual(peerWay(note, [], { p1: "right" }, []), { screen: false, side: "right", issue: null });
  assert.equal(peerWay(note, [], {}, []).issue, "unnamed");
  assert.equal(peerWay(note, [], {}, [{ computer: "Desktop", listed: true }]).issue, "unnamed");
  assert.equal(peerWay(note, [{ peer: "other" }], {}, named(true)).issue, "elsewhere");
  // The monitor dropped off the Windows desktop when it changed input: no screen to walk into.
  assert.equal(peerWay(note, [], {}, named(false)).issue, "gone");
  assert.equal(peerWay(note, [], {}, [...named(false), ...named(true)]).issue, "elsewhere");
});

test("what went down before sending started is released on this computer, and its repeats are not sent", () => {
  const held = new HeldInput();
  const ctrl = { vk: 0xa2, scan: 0x1d, extended: false };
  const a = { vk: 0x41, scan: 0x1e, extended: false };
  // Ctrl and the left button go down while this computer still has its keyboard and mouse.
  held.key(ctrl, true);
  held.button("left", true);
  assert.equal(heldBefore(held, { kind: "key", key: a, down: true }), null);
  assert.equal(heldBefore(held, { kind: "key", key: a, down: false }), null);
  assert.equal(heldBefore(held, { kind: "key", key: ctrl, down: true }), "repeat");
  assert.equal(heldBefore(held, { kind: "key", key: ctrl, down: false }), "release");
  // Released once: the next press of the same key is an ordinary one.
  assert.equal(heldBefore(held, { kind: "key", key: ctrl, down: true }), null);
  assert.equal(heldBefore(held, { kind: "button", button: "right", down: false }), null);
  assert.equal(heldBefore(held, { kind: "button", button: "left", down: false }), "release");
  assert.equal(held.size, 0);
});

test("leaving the shared monitor by the edge it was entered gives the cursor back at once, at that height", () => {
  // The Samsung shows the notebook; the cursor comes from the ASUS, on its right.
  const portals: Portal[] = [{ screen: samsung, peer: "nb" }];
  const crossed = crossing(desk, portals, [], { x: 3, y: 700 }, { x: -2, y: 700 })!;
  assert.equal(backSide(crossed.entry), "right");
  // On the notebook the same Samsung has another screen to its right (the ASUS on HDMI, which shows the desktop).
  const samsungFar: ScreenRect = { id: "samsung-usbc", physical: "SAM7173:HNMX", x: 0, y: 0, width: 1440, height: 2560 };
  const asusFar: ScreenRect = { id: "asus-hdmi", physical: "AUS:VG27", x: 1440, y: 500, width: 2560, height: 1440 };
  const there = [samsungFar, asusFar];
  const at = entryPoint(there, crossed.entry);
  assert.deepEqual(remoteMove(there, at, -300, 40, "right", samsungFar), { to: { x: at.x - 300, y: at.y + 40 } });
  // Without knowing the screen it came in on, the cursor walks onto the notebook's other screen first.
  assert.deepEqual(remoteMove(there, { x: 1430, y: 1280 }, 30, 0, "right"), { to: { x: 1460, y: 1280 } });
  // Knowing it, the same move goes back, and says where along that edge.
  const back = remoteMove(there, { x: 1430, y: 1280 }, 30, 0, "right", samsungFar);
  assert.deepEqual(back, { leave: { ratio: 1280 / 2559, screen: true } });
  // The desktop puts its cursor beside the Samsung's right edge, a few pixels into the ASUS, at the same height.
  const home = returnPoint(desk, portals, crossed, 1280 / 2559, true);
  assert.deepEqual(home, { x: 5, y: -500 + 1280 });
  // The other edges of that monitor still lead where the notebook's own layout says, and an older version that
  // does not say "screen" brings the cursor back where it waited.
  assert.deepEqual(remoteMove(there, { x: 700, y: 10 }, 0, -30, "right", samsungFar), { to: { x: 700, y: 0 } });
  assert.deepEqual(returnPoint(desk, portals, crossed, 0.5), { x: 3, y: 700 });
  assert.deepEqual(inputMessage({ t: "input-leave", sid: "s1", ratio: 0.5, screen: true }), { t: "input-leave", sid: "s1", ratio: 0.5, screen: true });
  assert.deepEqual(inputMessage({ t: "input-leave", sid: "s1", ratio: 0.5, screen: "yes" }), { t: "input-leave", sid: "s1", ratio: 0.5 });
  // A computer on one of Windows' protected screens says so when it refuses the cursor or gives it back; the mark
  // means nothing on an accepted entry.
  assert.deepEqual(inputMessage({ t: "input-leave", sid: "s1", ratio: 0.5, secure: true }), { t: "input-leave", sid: "s1", ratio: 0.5, secure: true });
  assert.deepEqual(inputMessage({ t: "input-leave", sid: "s1", ratio: 0.5, secure: 1 }), { t: "input-leave", sid: "s1", ratio: 0.5 });
  assert.deepEqual(inputMessage({ t: "input-entered", sid: "s1", ok: false, secure: true }), { t: "input-entered", sid: "s1", ok: false, secure: true });
  assert.deepEqual(inputMessage({ t: "input-entered", sid: "s1", ok: true, secure: true }), { t: "input-entered", sid: "s1", ok: true });
});

test("other programs that share keyboard and mouse are named once, whatever the case of the file", () => {
  assert.deepEqual(rivalsRunning(["explorer.exe", "PowerToys.MouseWithoutBorders.exe", "powertoys.mousewithoutbordershelper.exe", "barriers.exe"]), ["Mouse Without Borders (PowerToys)", "Barrier"]);
  assert.deepEqual(rivalsRunning(["powertoys.exe", "powertoys.awake.exe", "synergy-notes.exe", "deskswitch.exe"]), []);
});
