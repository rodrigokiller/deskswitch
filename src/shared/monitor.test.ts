import assert from "node:assert/strict";
import { test } from "node:test";
import {
  finishInputRequest,
  inputLabel,
  inputReading,
  inspectInputs,
  isBuiltIn,
  isVerifiedSamsungTarget,
  reconcile,
  samsungInputLabel,
  vcpInputs,
  verifiedSamsungPorts,
  withReading,
  type DisplayTarget,
} from "./monitor";

const target = (id: string, pathKnown = true): DisplayTarget => ({ id, pathKnown, name: "Identical 24", source: "DISPLAY1", connector: 10, hz: null, rotation: 1, bounds: null });
test("requests the capability list before VCP 60, once each, including on a partial read", () => {
  for (const ports of [{ advertised: [17, 18, 15] }, { advertised: null, portsUnavailable: true as const }]) {
    const calls: string[] = [];
    const result = inspectInputs(
      () => {
        calls.push("caps");
        return ports;
      },
      () => {
        calls.push("input");
        return 15;
      },
    );
    assert.deepEqual(calls, ["caps", "input"]);
    assert.deepEqual(result, { ...ports, input: 15, issue: null, at: result.at });
  }
});
test("an MST target can disappear, then return in a different order with only its last known reading", () => {
  const first = reconcile([], [target("upstream"), target("downstream")]);
  first[1] = withReading(first[1]!, { input: 17, advertised: null, issue: null, at: 1 });
  const missing = reconcile(first, [target("upstream")]);
  assert.equal(missing[1]?.online, false);
  const back = reconcile(missing, [target("downstream"), target("upstream")]);
  assert.equal(back.length, 2);
  assert.equal(back[0]?.lastInput, 17);
  assert.equal(back[0]?.stale, true);
  assert.equal(back[1]?.lastInput, null);
});
test("matching names, ordinal positions and temporary ids are not persistent identity", () => {
  const first = reconcile([], [target("first"), target("temporary", false)]).map((entry) => withReading(entry, { input: 15, advertised: null, at: 2, issue: null }));
  const next = reconcile(first, [target("another"), target("temporary", false)]);
  assert.deepEqual(
    next.map((entry) => [entry.target.id, entry.online, entry.lastInput]),
    [
      ["another", true, null],
      ["temporary", true, null],
      ["first", false, 15],
    ],
  );
});
test("a failed read retains the input as history, never as the new observation", () => {
  const [entry] = reconcile([], [target("one")]);
  const confirmed = withReading(entry!, { input: 17, advertised: null, issue: null, at: 1 });
  const failed = withReading(confirmed, { input: null, advertised: [15], issue: "unreachable", at: 2 });
  assert.equal(failed.reading?.input, null);
  assert.equal(failed.lastInput, 17);
  assert.equal(failed.reading?.issue, "unreachable");
});
test("a different monitor name on a reused path does not inherit a confirmed input", () => {
  const entry = reconcile([], [target("path")])[0]!;
  const previous = withReading(entry, { input: 17, advertised: [15, 17], at: 1, issue: null });
  assert.equal(reconcile([previous], [{ ...entry.target, name: "Different" }])[0]?.lastInput, null);
});
test("zero and non-input raw values do not erase the last valid source or imply a transport error", () => {
  const ports = [15, 17];
  const known = withReading(reconcile([], [target("path")])[0]!, inputReading(17, ports, 1));
  for (const raw of [0, 0x1100]) {
    const now = withReading(known, inputReading(raw, ports, 2));
    // An answer with nothing in the input's byte names no input; what came is kept for the diagnosis.
    assert.deepEqual(now.reading, { input: null, ...(raw ? { raw } : {}), advertised: ports, at: 2, issue: "unknownInput" });
    assert.equal(now.lastInput, 17);
  }
  assert.equal(inputReading(null, ports, 3).issue, "unreachable");
});
test("only the top-level VCP input capability supplies enumerated source codes", () => {
  assert.deepEqual(vcpInputs("(prot(monitor)vcp(10 14(60 02) 60(0F 11 12 11) D6(01 04)))"), [15, 17, 18]);
  for (const malformed of ["", "(vcp(14(60(11))))", "vcp(60)", "vcp(60(11 XY))", "vcp(60(11", "vcp(60(0F1))"]) assert.equal(vcpInputs(malformed), null);
  // Codes written with no space between them are still two hex digits each.
  assert.deepEqual(vcpInputs("(vcp(10 60(0F1112) D6(01 04)))"), [15, 17, 18]);
  assert.deepEqual(vcpInputs("(vcp(60(0F 1112 03)))"), [15, 17, 18, 3]);
  assert.equal(inputLabel(0xee), "VCP 0xEE");
});

test("known ports survive partial reads, refresh and temporary absence, but never cross identities", () => {
  const first = withReading(reconcile([], [target("first")])[0]!, inputReading(15, [15, 17, 18], 1));
  const refreshed = reconcile([first], [{ ...first.target, source: "DISPLAY9" }])[0]!;
  const partial = withReading(refreshed, { ...inputReading(17, null, 2), portsUnavailable: true });
  assert.deepEqual(partial.lastPorts, [15, 17, 18]);
  assert.equal(partial.reading?.advertised, null);
  assert.equal(partial.lastInput, 17);
  const absent = reconcile([partial], [])[0]!;
  assert.equal(absent.online, false);
  assert.deepEqual(reconcile([absent], [first.target])[0]?.lastPorts, first.lastPorts);
  assert.deepEqual(withReading(partial, inputReading(15, [15, 18], 3)).lastPorts, [15, 18]);
  for (const other of [target("second"), { ...first.target, name: "Replacement" }, target("first", false)]) assert.deepEqual(reconcile([partial], [other])[0]?.lastPorts, []);
});

test("only verified switch results advance the last known input", () => {
  const previous = withReading(reconcile([], [target("path")])[0]!, inputReading(15, [15, 17], 1));
  const pending = { ...previous, stale: true, pendingInput: 17 };
  for (const status of ["sentUnconfirmed", "deliveryUnknown", "reportedOtherInput", "missingTarget", "writeFailed"] as const) {
    const result = finishInputRequest(pending, 17, status, 2);
    assert.equal(result.pendingInput, null);
    assert.equal(result.lastInput, 15);
    assert.equal(result.stale, true);
  }
  const confirmed = finishInputRequest(pending, 17, "switchConfirmed", 2);
  assert.equal(confirmed.lastInput, 17);
  assert.deepEqual(confirmed.lastPorts, [15, 17]);
  assert.equal(confirmed.reading?.advertised, null);
  assert.equal(withReading(confirmed, inputReading(null, null, 3)).lastInput, 17);
  assert.equal(finishInputRequest(previous, 17, "switchConfirmed", 2), previous);
});

test("contradictory input codes are raw evidence, not physical port names", () => {
  const first = withReading(reconcile([], [target("path")])[0]!, inputReading(6, [1, 3], 1));
  assert.equal(first.mappingIssue, "inputConflict");
  assert.equal(inputLabel(1, !!first.mappingIssue), "VCP 0x01");
  assert.equal(inputLabel(3, !!first.mappingIssue), "VCP 0x03");
  assert.equal(first.lastInput, 6);
  for (const report of [inputReading(null, null, 2), inputReading(null, [1, 3], 2), inputReading(1, [3, 1], 2)]) assert.equal(withReading(first, report).mappingIssue, "inputConflict");
  assert.equal(withReading(first, inputReading(15, [15, 17], 2)).mappingIssue, null);
  assert.equal(reconcile([first], [target("other")])[0]?.mappingIssue, null);
});

test("a cold partial observation cannot identify ports from Windows, a cached list, or a separately read source", () => {
  const entry = reconcile([], [target("dp-path")])[0]!;
  for (const raw of [null, 0]) {
    const cold = withReading(entry, inputReading(raw, [1, 3], 1));
    assert.equal(cold.lastInput, null);
    assert.deepEqual(cold.lastPorts, [1, 3]);
    assert.equal(cold.mappingIssue, "inputUnverified");
    const disconnected = reconcile([cold], []);
    const back = reconcile(disconnected, [entry.target])[0]!;
    assert.equal(withReading(back, inputReading(1, null, 2)).mappingIssue, "inputUnverified");
    assert.equal(withReading(back, inputReading(6, [1, 3], 2)).mappingIssue, "inputConflict");
    assert.equal(withReading(back, inputReading(1, [3, 1], 2)).mappingIssue, null);
  }
});

test("only the same corroborated list survives incomplete reads as named history", () => {
  const known = withReading(reconcile([], [target("path")])[0]!, inputReading(15, [1, 15, 17], 1));
  for (const ports of [[17, 15, 1], null]) {
    const failed = withReading(known, inputReading(null, ports, 2));
    assert.equal(failed.mappingIssue, null);
    assert.equal(failed.lastInput, 15);
    assert.equal(failed.reading?.input, null);
  }
  const changed = withReading(known, inputReading(null, [1, 3], 2));
  assert.equal(changed.mappingIssue, "inputUnverified");
  assert.equal(withReading(changed, inputReading(15, null, 3)).mappingIssue, "inputUnverified");
  assert.equal(withReading(known, inputReading(6, null, 2)).mappingIssue, "inputUnverified");
});

test("a raw source without a port list confirms receipt of a code, not a physical input", () => {
  const entry = reconcile([], [target("dp-path")])[0]!;
  const raw = withReading(entry, { ...inputReading(6, null, 1), portsUnavailable: true });
  assert.equal(raw.lastInput, 6);
  assert.deepEqual(raw.lastPorts, []);
  assert.equal(raw.mappingIssue, "inputUnverified");
  assert.equal(withReading(raw, inputReading(6, [1, 3], 2)).mappingIssue, "inputConflict");
  assert.equal(withReading(raw, inputReading(15, [15, 17], 2)).mappingIssue, null);
});
test("the bench Samsung is known by its EDID on DisplayPort, straight or over USB-C, and nowhere else", () => {
  const samsung = { physical: "SAM:HNMX200072", name: "LS27A600U" };
  assert.equal(isVerifiedSamsungTarget({ ...samsung, connector: 10 }), true);
  assert.equal(isVerifiedSamsungTarget({ ...samsung, connector: 18 }), true);
  assert.equal(isVerifiedSamsungTarget({ ...samsung, connector: 5 }), false);
  assert.equal(isVerifiedSamsungTarget({ ...samsung, physical: "SAM:HNMX200073", connector: 10 }), false);
  assert.equal(isVerifiedSamsungTarget({ name: "LS27A600U", connector: 10 }), false);
});

test("a notebook's own screen is known by its connection type", () => {
  for (const connector of [6, 11, 13, 0x80000000, -0x80000000]) assert.equal(isBuiltIn({ connector }), true);
  for (const connector of [0, 4, 5, 10, 15, 16, 17, 18]) assert.equal(isBuiltIn({ connector }), false);
});

test("the bench Samsung names its three proven inputs, HDMI among them, and no other code", () => {
  assert.deepEqual(verifiedSamsungPorts.map(samsungInputLabel), ["DisplayPort", "USB-C", "HDMI"]);
  // 1 and 3 are what its own list advertises, and 6 was HDMI only on the old firmware.
  assert.deepEqual([1, 3, 6, 17].map(samsungInputLabel), [undefined, undefined, undefined, undefined]);
});

test("the input is the low byte of the monitor's answer; the whole answer is kept when it carries more", () => {
  assert.deepEqual(inputReading(0x11, [15, 17], 1), { input: 17, advertised: [15, 17], at: 1, issue: null });
  // A monitor that fills the high byte: the input is still HDMI 1, and the diagnosis can show what came.
  assert.deepEqual(inputReading(0x0f11, [15, 17], 1), { input: 17, raw: 0x0f11, advertised: [15, 17], at: 1, issue: null });
  // Nothing in the low byte names no input.
  assert.deepEqual(inputReading(0x0100, [15, 17], 1), { input: null, raw: 0x0100, advertised: [15, 17], at: 1, issue: "unknownInput" });
  assert.deepEqual(inputReading(null, null, 1), { input: null, advertised: null, at: 1, issue: "unreachable" });
});
