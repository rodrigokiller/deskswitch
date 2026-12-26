import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HeldInput,
  acceleratorKeys,
  backSide,
  clampToDesktop,
  crossing,
  defaultInput,
  entryPoint,
  exits,
  followTarget,
  heldBefore,
  homeScreens,
  inputMessage,
  inputOptionsChanged,
  inputOptionsReset,
  inputSettings,
  namedReturn,
  peerWay,
  matchesAccelerator,
  remoteMove,
  returnPoint,
  rivalsRunning,
  screenAt,
  type Leave,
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
  // It also says which monitor the cursor was on, and where along that monitor's edge.
  assert.deepEqual(crossed?.entry, { kind: "side", side: "left", ratio: (600 + 500) / 2559, beside: { physical: "IVM:PL27", ratio: (600 - 180) / 1079 } });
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

// The owner's desk with a fourth monitor: the VG248 stands above the ASUS and only the desktop is plugged into it. The
// Samsung and the ASUS show the notebook; the Iiyama, on the right, shows the desktop too.
const tall: ScreenRect = { id: "samsung", physical: "SAM:HNMX", x: -1440, y: -1300, width: 1440, height: 2560 };
const middle: ScreenRect = { id: "asus", physical: "AUS:VG279", x: 0, y: 0, width: 1920, height: 1080 };
const above: ScreenRect = { id: "vg248", physical: "AUS:VG248", x: 0, y: -1080, width: 1920, height: 1080 };
const beside: ScreenRect = { id: "iiyama", physical: "IVM:PL27", x: 1920, y: 0, width: 1920, height: 1080 };
const four = [tall, above, middle, beside];
const shows: Portal[] = [
  { screen: tall, peer: "nb" },
  { screen: middle, peer: "nb" },
];
// The notebook has the same Samsung and ASUS, and a virtual screen nobody sees to the right of the ASUS.
const tallThere: ScreenRect = { id: "nb-samsung", physical: "SAM:HNMX", x: 0, y: 0, width: 1440, height: 2560 };
const middleThere: ScreenRect = { id: "nb-asus", physical: "AUS:VG279", x: 1440, y: 900, width: 1920, height: 1080 };
const virtual: ScreenRect = { id: "nb-virtual", physical: "MTT:VDD", x: 3360, y: 900, width: 1920, height: 1080 };
const there = [tallThere, middleThere, virtual];
/** A move that gives the cursor back, and how. */
function leaving(moved: ReturnType<typeof remoteMove>): Leave {
  assert.ok("leave" in moved);
  return moved.leave;
}

test("the cursor leaves a shared monitor by any edge that has a screen of the computer in use beyond it", () => {
  const ways = exits(four, shows, "nb");
  assert.deepEqual(ways, [
    // Beside the Samsung, only where the VG248 stands: lower down the ASUS shows the notebook too.
    { physical: "SAM:HNMX", side: "right", from: 220 / 2559, to: 1299 / 2559 },
    { physical: "AUS:VG279", side: "right", from: 0, to: 1 },
    { physical: "AUS:VG279", side: "top", from: 0, to: 1 },
  ]);
  assert.deepEqual(exits(four, shows, "other"), []);
  // From the Iiyama into the ASUS, by its right edge.
  const crossed = crossing(four, shows, [], { x: 1925, y: 500 }, { x: 1915, y: 500 })!;
  assert.equal(backSide(crossed.entry), "right");
  const at = entryPoint(there, crossed.entry);
  assert.equal(screenAt(there, at)?.id, "nb-asus");
  // Up, toward the VG248. Without the ways back the cursor stops at the top of the ASUS: the bug the owner met.
  assert.deepEqual(remoteMove(there, at, 0, -2000, "right", middleThere), { to: { x: at.x, y: 900 } });
  const up = leaving(remoteMove(there, at, 0, -2000, "right", middleThere, { exits: ways }));
  assert.deepEqual<Leave>(up, { ratio: (at.x - 1440) / 1919, edge: { physical: "AUS:VG279", side: "top" } });
  // The desktop puts its cursor on the VG248, right above the same spot of the ASUS.
  assert.deepEqual(namedReturn(four, shows, up), { x: at.x - 1440, y: -6 });
  // Right, toward the Iiyama, having come in from above: the notebook's virtual screen does not take the cursor.
  assert.deepEqual(remoteMove(there, { x: 3355, y: 1400 }, 30, 0, "top", middleThere), { to: { x: 3385, y: 1400 } });
  const right = leaving(remoteMove(there, { x: 3355, y: 1400 }, 30, 0, "top", middleThere, { exits: ways }));
  assert.deepEqual<Leave>(right, { ratio: 500 / 1079, edge: { physical: "AUS:VG279", side: "right" } });
  assert.deepEqual(namedReturn(four, shows, right), { x: 1925, y: 500 });
  // From the Samsung, right goes to the VG248 where it stands beside it, and into the notebook's ASUS lower down.
  const high = leaving(remoteMove(there, { x: 1435, y: 300 }, 30, 0, "right", middleThere, { exits: ways }));
  assert.deepEqual<Leave>(high, { ratio: 300 / 2559, edge: { physical: "SAM:HNMX", side: "right" } });
  assert.deepEqual(namedReturn(four, shows, high), { x: 5, y: -1000 });
  assert.deepEqual(remoteMove(there, { x: 1435, y: 1500 }, 30, 0, "right", middleThere, { exits: ways }), { to: { x: 1465, y: 1500 } });
  // Moves inside the monitor, and past an edge nobody stands beyond, are the notebook's own business.
  assert.deepEqual(remoteMove(there, at, -100, 50, "right", middleThere, { exits: ways }), { to: { x: at.x - 100, y: at.y + 50 } });
  assert.deepEqual(remoteMove(there, { x: 2000, y: 1900 }, 0, 500, "right", middleThere, { exits: ways }), { to: { x: 2000, y: 1979 } });
  // A monitor the desktop no longer has, or one it does not keep for itself: back as without that word.
  assert.equal(namedReturn([above, beside], [], { ratio: 0.5, edge: { physical: "AUS:VG279", side: "top" } }), null);
  assert.equal(namedReturn(four, shows, { ratio: 0.5, onto: { physical: "AUS:VG279", rx: 0.5, ry: 0.5 } }), null);
  assert.equal(namedReturn(four, shows, { ratio: 0.5 }), null);
});

test("a cursor that comes in by a side lands beside the monitor it left, never on one that shows the other computer", () => {
  // The notebook in use, with the desktop placed above it: up from its ASUS.
  const neighbors = [{ peer: "pc", side: "top" as const }];
  const crossed = crossing(there, [], neighbors, { x: 2000, y: 902 }, { x: 2000, y: 890 })!;
  assert.deepEqual(crossed.entry, { kind: "side", side: "bottom", ratio: 2000 / 5279, beside: { physical: "AUS:VG279", ratio: 560 / 1919 } });
  const home = homeScreens(four, shows);
  assert.deepEqual(
    home.map((screen) => screen.id),
    ["vg248", "iiyama"],
  );
  // On the desktop the VG248 stands right above that monitor: the cursor appears there, above the spot it left.
  const at = entryPoint(four, crossed.entry, home);
  assert.deepEqual(at, { x: 560, y: -1 });
  // What happened before: it came in at the bottom of the ASUS, which shows the notebook, and crossed it unseen.
  const plain = { kind: "side" as const, side: "bottom" as const, ratio: 2000 / 5279 };
  assert.deepEqual(entryPoint(four, plain), { x: 560, y: 1079 });
  // A notebook that does not say which monitor it left still puts the cursor on a screen that shows the desktop.
  assert.equal(screenAt(home, entryPoint(four, plain, home))?.id, "iiyama");
  // From a monitor the desktop has nothing above, the same.
  const fromTall = crossing(there, [], neighbors, { x: 700, y: 2 }, { x: 700, y: -10 })!;
  assert.equal(screenAt(home, entryPoint(four, fromTall.entry, home))?.id, "vg248");
  // Back down from the VG248: the ASUS shows the notebook, so stepping onto it gives the cursor back on it.
  assert.deepEqual(remoteMove(four, at, 0, 50, "bottom", null), { to: { x: 560, y: 49 } });
  const down = leaving(remoteMove(four, at, 0, 50, "bottom", null, { theirs: [middle] }));
  assert.deepEqual<Leave>(down, { ratio: 2000 / 5279, onto: { physical: "AUS:VG279", rx: 560 / 1920, ry: 49 / 1080 } });
  assert.deepEqual(namedReturn(there, [], down), { x: 2000, y: 949 });
  // Within the VG248, or onto the Iiyama, the cursor stays on the desktop.
  assert.deepEqual(remoteMove(four, at, 30, -40, "bottom", null, { theirs: [middle] }), { to: { x: 590, y: -41 } });
  assert.deepEqual(remoteMove(four, { x: 1900, y: 500 }, 40, 0, "bottom", null, { theirs: [tall] }), { to: { x: 1940, y: 500 } });
});

test("a cursor found on a monitor that shows the other computer hands over at the next move", () => {
  // Dragged onto the ASUS and let go there, or the ASUS came to show the notebook with the cursor on it: it need not
  // walk out and back in. It waits on the nearest screen of the desktop, the VG248 above.
  const found = crossing(four, shows, [], { x: 900, y: 300 }, { x: 905, y: 302 })!;
  assert.equal(found.peer, "nb");
  assert.deepEqual(found.park, { x: 900, y: -1 });
  assert.deepEqual(found.entry, { kind: "screen", side: "top", ratio: 905 / 1919, physical: "AUS:VG279", rx: 905 / 1920, ry: 302 / 1080 });
  // From one monitor that shows the notebook onto another: the same.
  assert.equal(crossing(four, shows, [], { x: -5, y: 300 }, { x: 5, y: 300 })?.entry.kind, "screen");
  // Leaving such a monitor for a screen of the desktop is no crossing.
  assert.equal(crossing(four, shows, [], { x: 900, y: 3 }, { x: 900, y: -4 }), null);
  // Every screen shows the notebook: the cursor has nowhere to wait, and following the screens is the way.
  const all: Portal[] = four.map((screen) => ({ screen, peer: "nb" }));
  assert.equal(crossing(four, all, [], { x: 900, y: 300 }, { x: 905, y: 302 }), null);
});

test("what a session says about the desk is checked piece by piece, and a piece out of shape is left out", () => {
  const enter = { t: "input-enter", sid: "s1", entry: { kind: "side", side: "bottom", ratio: 0.4, beside: { physical: "AUS278F:R1LMQS012345", ratio: 0.3 } } };
  // Keys from the product code are read as the monitor's key, as everywhere else.
  assert.deepEqual(inputMessage(enter), { t: "input-enter", sid: "s1", entry: { kind: "side", side: "bottom", ratio: 0.4, beside: { physical: "AUS:R1LMQS012345", ratio: 0.3 } } });
  assert.deepEqual(inputMessage({ ...enter, entry: { kind: "side", side: "bottom", ratio: 0.4, beside: { physical: "X", ratio: 3 } } }), {
    t: "input-enter",
    sid: "s1",
    entry: { kind: "side", side: "bottom", ratio: 0.4 },
  });
  const said = inputMessage({
    ...enter,
    exits: [{ physical: "AUS:VG279", side: "top", from: 0, to: 1 }, { physical: "AUS:VG279", side: "up", from: 0, to: 1 }, { physical: "AUS:VG279", side: "left", from: 0.8, to: 0.2 }, "x"],
    mine: ["IVM:PL27", 7, ""],
  });
  assert.deepEqual(said && "exits" in said && said.exits, [{ physical: "AUS:VG279", side: "top", from: 0, to: 1 }]);
  assert.deepEqual(said && "mine" in said && said.mine, ["IVM:PL27"]);
  assert.deepEqual(inputMessage({ ...enter, exits: "all", mine: {} }), inputMessage(enter));
  const leave = { t: "input-leave", sid: "s1", ratio: 0.5 };
  assert.deepEqual(inputMessage({ ...leave, edge: { physical: "AUS:VG279", side: "top" } }), { ...leave, edge: { physical: "AUS:VG279", side: "top" } });
  assert.deepEqual(inputMessage({ ...leave, onto: { physical: "AUS:VG279", rx: 0.2, ry: 0.9 } }), { ...leave, onto: { physical: "AUS:VG279", rx: 0.2, ry: 0.9 } });
  assert.deepEqual(inputMessage({ ...leave, edge: { physical: "AUS:VG279", side: "behind" }, onto: { physical: "AUS:VG279", rx: 2, ry: 0 } }), leave);
});

test("other programs that share keyboard and mouse are named once, whatever the case of the file", () => {
  assert.deepEqual(rivalsRunning(["explorer.exe", "PowerToys.MouseWithoutBorders.exe", "powertoys.mousewithoutbordershelper.exe", "barriers.exe"]), ["Mouse Without Borders (PowerToys)", "Barrier"]);
  assert.deepEqual(rivalsRunning(["powertoys.exe", "powertoys.awake.exe", "synergy-notes.exe", "deskswitch.exe"]), []);
});

test("back to the usual puts back following the screens and the sides, only while this computer sends", () => {
  const mine = { mode: "both" as const, follow: false, neighbors: { nb: "right" as const, gone: "top" as const } };
  assert.deepEqual(inputOptionsChanged({ ...defaultInput, mode: "both" }, ["nb"]), []);
  assert.deepEqual(inputOptionsChanged(mine, ["nb"]), ["follow", "neighbors"]);
  // A side kept for a computer that is no longer paired shows nowhere: it does not count.
  assert.deepEqual(inputOptionsChanged(mine, ["other"]), ["follow"]);
  // Receiving only or off, neither option is on the page.
  assert.deepEqual(inputOptionsChanged({ ...mine, mode: "receive" }, ["nb"]), []);
  assert.deepEqual(inputOptionsChanged({ ...mine, mode: "off" }, ["nb"]), []);
  const { apply, undo } = inputOptionsReset(mine, ["nb"]);
  assert.deepEqual(apply, { follow: true, neighbors: {} });
  // The mode is never touched, and undoing gives back every side, the kept one too.
  assert.deepEqual({ ...mine, ...apply, ...undo }, mine);
  assert.deepEqual(inputOptionsReset({ ...mine, follow: true }, ["nb"]).apply, { neighbors: {} });
  assert.deepEqual(inputOptionsReset(mine, ["other"]).apply, { follow: true });
});
