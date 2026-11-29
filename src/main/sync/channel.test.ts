import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, connect, type Socket } from "node:net";
import { test } from "node:test";
import { Channel, FrameReader, frame, type Identity, type Mode, type PeerHello } from "./channel";
import { newKeyPair } from "./crypto";

const desktop: Identity = { id: "desktop-id", name: "Desktop", keys: newKeyPair() };
const notebook: Identity = { id: "notebook-id", name: "Notebook", keys: newKeyPair() };

async function link(options: { mode: Mode; initiator?: Identity; accept?: (peer: PeerHello, mode: Mode) => boolean; acceptInitiator?: (peer: PeerHello, mode: Mode) => boolean }) {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = (server.address() as { port: number }).port;
  const accepted = once(server, "connection") as Promise<[Socket]>;
  const client = connect(port, "127.0.0.1");
  const [socket] = await accepted;
  server.close();
  const responder = new Channel(socket, { role: "responder", identity: notebook, accept: options.accept ?? (() => true) });
  const initiator = new Channel(client, { role: "initiator", identity: options.initiator ?? desktop, mode: options.mode, accept: options.acceptInitiator ?? (() => true) });
  return { initiator, responder };
}

test("frames split across chunks and glued together come out whole", () => {
  const reader = new FrameReader();
  const both = Buffer.concat([frame(Buffer.from("alpha")), frame(Buffer.from("beta"))]);
  assert.deepEqual(reader.push(both.subarray(0, 3)), []);
  assert.deepEqual(
    reader.push(both.subarray(3)).map((item) => item.toString()),
    ["alpha", "beta"],
  );
  const huge = Buffer.alloc(4);
  huge.writeUInt32BE(10 * 1024 * 1024);
  assert.throws(() => new FrameReader().push(huge));
});

test("a pairing connection opens on both sides with the same code, then carries sealed messages", async () => {
  const { initiator, responder } = await link({ mode: "pair" });
  const [[peerOfInitiator, mode, codeA], [peerOfResponder, , codeB]] = await Promise.all([once(initiator, "open"), once(responder, "open")]);
  assert.equal(mode, "pair");
  assert.equal(peerOfInitiator.id, "notebook-id");
  assert.equal(peerOfResponder.name, "Desktop");
  assert.equal(codeA, codeB);
  const received = once(responder, "message");
  initiator.send({ t: "pair", accept: true });
  assert.deepEqual((await received)[0], { t: "pair", accept: true });
  initiator.close();
  await once(responder, "close");
});

test("a session from an unknown computer is refused by the responder", async () => {
  const { initiator, responder } = await link({ mode: "session", accept: (peer, mode) => mode === "session" && peer.staticKey === "someone else" });
  const [reason] = await once(responder, "close");
  assert.equal(reason, "refused");
  await once(initiator, "close");
});

test("a computer that claims a paired id without its key never opens", async () => {
  const impostor: Identity = { id: desktop.id, name: "Desktop", keys: newKeyPair() };
  // The responder knows the desktop's real key; the impostor shows another one and is refused before any keys.
  const { initiator, responder } = await link({ mode: "session", initiator: impostor, accept: (peer) => peer.staticKey === desktop.keys.publicKey });
  await Promise.all([once(responder, "close"), once(initiator, "close")]);
  assert.equal(responder.peer, null);
});

test("a computer that shows a paired public key without holding its private key cannot prove it", async () => {
  const stolen: Identity = { id: desktop.id, name: "Desktop", keys: { publicKey: desktop.keys.publicKey, privateKey: newKeyPair().privateKey } };
  const { initiator, responder } = await link({ mode: "session", initiator: stolen, accept: (peer) => peer.staticKey === desktop.keys.publicKey });
  let opened = false;
  responder.on("open", () => (opened = true));
  const [reason] = await once(responder, "close");
  assert.equal(reason, "protocol");
  assert.equal(opened, false);
  initiator.close();
});
