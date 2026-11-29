import { EventEmitter } from "node:events";
import type { Socket } from "node:net";
import { newKeyPair, Opener, Sealer, sessionKeys, validPublicKey, type KeyPair } from "./crypto";

// One connection between two DeskSwitch instances. Frames carry a 4-byte length. The two hello frames go in clear
// (ids, names and public keys only); after them, both sides prove their keys with a sealed "ready" and every later
// message is sealed JSON. A pairing connection ends after the decision; a session stays open with pings.

const maxFrame = 512 * 1024;
const handshakeMs = 10_000;
const pingMs = 15_000;
const silenceMs = 45_000;
export const protocolVersion = 1;

export interface Identity {
  id: string;
  name: string;
  keys: KeyPair;
}
export interface PeerHello {
  id: string;
  name: string;
  staticKey: string;
}
export type Mode = "pair" | "session";
export type Message = { t: string } & Record<string, unknown>;

/** Splits a byte stream into frames; refuses a frame larger than the limit. */
export class FrameReader {
  private buffer = Buffer.alloc(0);
  push(chunk: Buffer): Buffer[] {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    const frames: Buffer[] = [];
    while (this.buffer.length >= 4) {
      const size = this.buffer.readUInt32BE(0);
      if (size > maxFrame) throw new Error("Frame too large");
      if (this.buffer.length < 4 + size) break;
      frames.push(this.buffer.subarray(4, 4 + size));
      this.buffer = this.buffer.subarray(4 + size);
    }
    return frames;
  }
}
export function frame(payload: Buffer): Buffer {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(payload.length);
  return Buffer.concat([head, payload]);
}

const text = (value: unknown, max: number) => typeof value === "string" && value.length > 0 && value.length <= max;
function hello(value: unknown): (PeerHello & { ephemeralKey: string; mode: Mode }) | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (item.t !== "hello" || item.v !== protocolVersion || (item.mode !== "pair" && item.mode !== "session")) return null;
  if (!text(item.id, 64) || !text(item.name, 64) || !validPublicKey(item.staticKey) || !validPublicKey(item.ephemeralKey)) return null;
  return { id: item.id as string, name: item.name as string, staticKey: item.staticKey as string, ephemeralKey: item.ephemeralKey as string, mode: item.mode };
}

export interface ChannelOptions {
  role: "initiator" | "responder";
  identity: Identity;
  /** The initiator's mode; the responder takes the one in the hello it receives. */
  mode?: Mode;
  /** Decides whether a hello is acceptable: for a session, the peer must be paired with that static key. */
  accept: (peer: PeerHello, mode: Mode) => boolean;
}

/**
 * Events: "open" (peer, mode, code) once both keys are proven; "message" (Message); "close" (reason).
 * close() is idempotent and destroys the socket.
 */
export class Channel extends EventEmitter {
  peer: PeerHello | null = null;
  mode: Mode | null;
  private readonly reader = new FrameReader();
  private readonly ephemeral = newKeyPair();
  private sealer: Sealer | null = null;
  private opener: Opener | null = null;
  private state: "hello" | "ready" | "open" | "closed" = "hello";
  private readonly timers: ReturnType<typeof setTimeout>[] = [];
  private heard = Date.now();
  private code = "";

  constructor(
    private readonly socket: Socket,
    private readonly options: ChannelOptions,
  ) {
    super();
    this.mode = options.mode ?? null;
    socket.setNoDelay(true);
    socket.on("data", (chunk: Buffer) => this.receive(chunk));
    socket.on("error", () => this.close("socket"));
    socket.on("close", () => this.close("closed"));
    this.timers.push(setTimeout(() => this.state !== "open" && this.close("handshake timeout"), handshakeMs));
    if (options.role === "initiator") this.sendClear(this.ownHello());
  }

  send(message: Message) {
    if (this.state !== "open" || !this.sealer) return false;
    this.socket.write(frame(this.sealer.seal(Buffer.from(JSON.stringify(message)))));
    return true;
  }

  /** Bytes written but not yet handed to the network. */
  backlog() {
    return this.socket.writableLength;
  }

  /** Lets the queued frames go out, then closes; destroys the socket if the other side does not answer in time. */
  finish(reason = "closed") {
    if (this.state === "closed") return;
    this.socket.end();
    this.timers.push(setTimeout(() => this.close(reason), 2_000));
  }

  close(reason = "closed") {
    if (this.state === "closed") return;
    this.state = "closed";
    for (const timer of this.timers) clearTimeout(timer);
    this.socket.destroy();
    this.emit("close", reason);
  }

  private ownHello() {
    const { id, name, keys } = this.options.identity;
    return { t: "hello", v: protocolVersion, mode: this.mode, id, name, staticKey: keys.publicKey, ephemeralKey: this.ephemeral.publicKey };
  }

  private sendClear(message: object) {
    this.socket.write(frame(Buffer.from(JSON.stringify(message))));
  }

  private receive(chunk: Buffer) {
    try {
      for (const payload of this.reader.push(chunk)) {
        if (this.state === "closed") return;
        this.heard = Date.now();
        if (this.state === "hello") this.onHello(JSON.parse(payload.toString("utf8")));
        else this.onSealed(payload);
      }
    } catch {
      this.close("protocol");
    }
  }

  private onHello(value: unknown) {
    const other = hello(value);
    if (!other || other.id === this.options.identity.id) return this.close("bad hello");
    if (this.options.role === "responder") this.mode = other.mode;
    else if (other.mode !== this.mode) return this.close("mode mismatch");
    if (!this.options.accept(other, this.mode!)) return this.close("refused");
    this.peer = { id: other.id, name: other.name, staticKey: other.staticKey };
    const own = { id: this.options.identity.id, staticKey: this.options.identity.keys.publicKey, ephemeralKey: this.ephemeral.publicKey };
    const [initiator, responder] = this.options.role === "initiator" ? [own, other] : [other, own];
    if (this.options.role === "responder") this.sendClear(this.ownHello());
    const keys = sessionKeys(this.options.role, { static: this.options.identity.keys, ephemeral: this.ephemeral }, initiator, responder, this.mode!);
    this.sealer = new Sealer(keys.send);
    this.opener = new Opener(keys.receive);
    this.code = keys.code;
    this.state = "ready";
    // The initiator proves its keys first; the responder answers only after opening that proof.
    if (this.options.role === "initiator") this.socket.write(frame(this.sealer.seal(Buffer.from('{"t":"ready"}'))));
  }

  private onSealed(payload: Buffer) {
    const message = JSON.parse(this.opener!.open(payload).toString("utf8")) as Message;
    if (!message || typeof message.t !== "string") return this.close("protocol");
    if (this.state === "ready") {
      if (message.t !== "ready") return this.close("protocol");
      if (this.options.role === "responder") this.socket.write(frame(this.sealer!.seal(Buffer.from('{"t":"ready"}'))));
      this.state = "open";
      this.timers.push(
        setInterval(() => {
          if (Date.now() - this.heard > silenceMs) this.close("silent");
          else this.send({ t: "ping" });
        }, pingMs),
      );
      this.emit("open", this.peer, this.mode, this.code);
      return;
    }
    if (message.t !== "ping") this.emit("message", message);
  }
}
