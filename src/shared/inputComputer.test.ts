import assert from "node:assert/strict";
import { test } from "node:test";
import { asksOwner, likelyOwner, shownInput, visibleComputer, type InputComputer } from "./inputComputer";
import { inputReading, reconcile, withReading, type DisplayTarget } from "./monitor";

const target = (patch: Partial<DisplayTarget> = {}): DisplayTarget => ({
  id: "path-a",
  name: "Panel 24",
  pathKnown: true,
  source: "TEST1",
  bounds: null,
  connector: 5,
  rotation: 1,
  hz: 60,
  physical: "AUS-1",
  ...patch,
});
const read = (input: number | null) => withReading(reconcile([], [target()])[0]!, inputReading(input, [15, 17, 18], 1));
const named = (input: number, computer: string): InputComputer => ({ path: "path-a", model: "Panel 24", connector: 5, input, computer });
const peer = (online: boolean, monitors: string[]) => ({ online, state: { monitors: monitors.map((physical) => ({ physical })) } });

test("the shown input is the confirmed one, and only while it is fresh and among the inputs that can carry a name", () => {
  assert.equal(shownInput(read(17)), 17);
  // Never read, a failed reading, a request on its way and a retained reading show nothing for sure.
  assert.equal(shownInput(reconcile([], [target()])[0]!), null);
  assert.equal(shownInput(read(null)), null);
  assert.equal(shownInput({ ...read(17), pendingInput: 15 }), null);
  assert.equal(shownInput({ ...read(17), stale: true }), null);
  // A code outside the list the monitor advertises names no port.
  assert.equal(shownInput(read(4)), null);
  assert.equal(visibleComputer(read(17), [named(17, "Notebook")]), "Notebook");
  assert.equal(visibleComputer(read(17), [named(15, "Desktop")]), undefined);
});

test("a screen asks whose it is only where computers are told apart and its confirmed input has no name", () => {
  const entry = read(17);
  // One computer alone, with no name anywhere: nothing to ask.
  assert.equal(asksOwner(entry, [], false), false);
  assert.equal(asksOwner(entry, [], true), true);
  // Names already in use on another monitor count as telling computers apart.
  assert.equal(asksOwner(entry, [{ ...named(15, "Desktop"), path: "path-b" }], false), true);
  assert.equal(asksOwner(entry, [named(17, "Notebook")], true), false);
  // Another input of the same monitor has a name, the shown one has not.
  assert.equal(asksOwner(entry, [named(15, "Desktop")], true), true);
  assert.equal(asksOwner(read(null), [], true), false);
});

test("the suggested owner is this computer when some computer is paired and none connected reaches the monitor", () => {
  assert.equal(likelyOwner("AUS-1", "Desktop", [peer(true, ["SAM-1"])]), "Desktop");
  // The notebook reaches it too: either could be on it, so nothing is suggested.
  assert.equal(likelyOwner("AUS-1", "Desktop", [peer(true, ["SAM-1", "AUS-1"])]), null);
  // Out of reach, what it reached before says nothing about now.
  assert.equal(likelyOwner("AUS-1", "Desktop", [peer(false, ["AUS-1"])]), "Desktop");
  assert.equal(likelyOwner("AUS-1", "Desktop", [{ online: true, state: null }]), "Desktop");
  // Nothing paired, the only answer on offer is this computer already; no physical key, no match across computers.
  assert.equal(likelyOwner("AUS-1", "Desktop", []), null);
  assert.equal(likelyOwner(undefined, "Desktop", [peer(true, [])]), null);
  assert.equal(likelyOwner("AUS-1", "", [peer(true, [])]), null);
});
