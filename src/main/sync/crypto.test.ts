import assert from "node:assert/strict";
import { test } from "node:test";
import { newKeyPair, Opener, Sealer, sessionKeys, validPublicKey } from "./crypto";

function pair(mode: "pair" | "session" = "session", responderStatic = newKeyPair()) {
  const desktop = { static: newKeyPair(), ephemeral: newKeyPair() };
  const notebook = { static: responderStatic, ephemeral: newKeyPair() };
  const initiator = { id: "desktop", staticKey: desktop.static.publicKey, ephemeralKey: desktop.ephemeral.publicKey };
  const responder = { id: "notebook", staticKey: notebook.static.publicKey, ephemeralKey: notebook.ephemeral.publicKey };
  return { desktop, notebook, initiator, responder, a: sessionKeys("initiator", desktop, initiator, responder, mode), b: sessionKeys("responder", notebook, initiator, responder, mode) };
}

test("both sides derive crossed keys and the same pairing code", () => {
  const { a, b } = pair("pair");
  assert.deepEqual(a.send, b.receive);
  assert.deepEqual(a.receive, b.send);
  assert.notDeepEqual(a.send, a.receive);
  assert.match(a.code, /^\d{6}$/);
  assert.equal(a.code, b.code);
});

test("a side holding a different static key than the one announced gets other keys", () => {
  const { desktop, initiator, responder } = pair();
  const impostor = { static: newKeyPair(), ephemeral: newKeyPair() };
  const claimed = { ...responder, ephemeralKey: impostor.ephemeral.publicKey };
  const honest = sessionKeys("initiator", desktop, initiator, claimed, "session");
  const forged = sessionKeys("responder", impostor, initiator, claimed, "session");
  assert.notDeepEqual(honest.send, forged.receive);
});

test("sealed frames open in order once; tampering, replay and reordering fail", () => {
  const { a, b } = pair();
  const sealer = new Sealer(a.send),
    opener = new Opener(b.receive);
  const first = sealer.seal(Buffer.from("one")),
    second = sealer.seal(Buffer.from("two"));
  assert.equal(opener.open(first).toString(), "one");
  assert.throws(() => opener.open(first));
  const tampered = Buffer.from(second);
  tampered[0] = tampered[0]! ^ 1;
  assert.throws(() => opener.open(tampered));
  assert.equal(opener.open(second).toString(), "two");
  const later = new Opener(b.receive);
  assert.throws(() => later.open(second));
});

test("public keys are checked before use", () => {
  assert.equal(validPublicKey(newKeyPair().publicKey), true);
  assert.equal(validPublicKey("short"), false);
  assert.equal(validPublicKey(42), false);
});
