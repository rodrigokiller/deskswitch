import { createCipheriv, createDecipheriv, createHash, createHmac, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, type KeyObject } from "node:crypto";

// Keys and ciphers of DeskSwitch Sync, on node:crypto alone.
// Each computer has a long-term X25519 key (its identity, saved at pairing). Every connection adds a fresh X25519 key on
// each side and mixes three exchanges (ephemeral-ephemeral, initiator static-responder ephemeral, initiator ephemeral-
// responder static), so only the holders of both saved keys get the session keys, and a later key leak does not open
// past sessions. Messages then travel in AES-256-GCM, one key and one counter per direction.

export interface KeyPair {
  /** Raw 32-byte public key, base64url (JWK "x"). */
  publicKey: string;
  /** PKCS#8 DER, base64. Stays on this computer. */
  privateKey: string;
}

export function newKeyPair(): KeyPair {
  const { publicKey, privateKey } = generateKeyPairSync("x25519");
  return { publicKey: publicKey.export({ format: "jwk" }).x!, privateKey: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64") };
}

export function validPublicKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(value)) return false;
  try {
    publicKey(value);
    return true;
  } catch {
    return false;
  }
}

const publicKey = (raw: string): KeyObject => createPublicKey({ key: { kty: "OKP", crv: "X25519", x: raw }, format: "jwk" });
const privateKey = (der: string): KeyObject => createPrivateKey({ key: Buffer.from(der, "base64"), format: "der", type: "pkcs8" });
const exchange = (own: KeyPair, other: string) => diffieHellman({ privateKey: privateKey(own.privateKey), publicKey: publicKey(other) });

export interface HandshakeSide {
  id: string;
  staticKey: string;
  ephemeralKey: string;
}

export interface SessionKeys {
  send: Buffer;
  receive: Buffer;
  /** Six digits both screens show at pairing; equal codes mean nobody sits between the two computers. */
  code: string;
}

/** Session keys from one side's view. `role` tells which side opened the connection. */
export function sessionKeys(role: "initiator" | "responder", own: { static: KeyPair; ephemeral: KeyPair }, initiator: HandshakeSide, responder: HandshakeSide, mode: "pair" | "session"): SessionKeys {
  const other = role === "initiator" ? responder : initiator;
  const secrets =
    role === "initiator"
      ? [exchange(own.ephemeral, other.ephemeralKey), exchange(own.static, other.ephemeralKey), exchange(own.ephemeral, other.staticKey)]
      : [exchange(own.ephemeral, other.ephemeralKey), exchange(own.ephemeral, other.staticKey), exchange(own.static, other.ephemeralKey)];
  const transcript = createHash("sha256")
    .update(JSON.stringify(["deskswitch-sync/1", mode, initiator.id, initiator.staticKey, initiator.ephemeralKey, responder.id, responder.staticKey, responder.ephemeralKey]))
    .digest();
  const keys = Buffer.from(hkdfSync("sha256", Buffer.concat(secrets), transcript, "deskswitch-sync/1 keys", 96));
  const toResponder = keys.subarray(0, 32),
    toInitiator = keys.subarray(32, 64),
    confirm = keys.subarray(64, 96);
  const code = (createHmac("sha256", confirm).update("pairing code").digest().readUInt32BE(0) % 1_000_000).toString().padStart(6, "0");
  return role === "initiator" ? { send: toResponder, receive: toInitiator, code } : { send: toInitiator, receive: toResponder, code };
}

const nonce = (counter: bigint) => {
  const bytes = Buffer.alloc(12);
  bytes.writeBigUInt64BE(counter, 4);
  return bytes;
};

/** One direction of a session: each message gets the next counter as its nonce, so a replayed or reordered frame fails. */
export class Sealer {
  private counter = 0n;
  constructor(private readonly key: Buffer) {}
  seal(plain: Buffer): Buffer {
    const cipher = createCipheriv("aes-256-gcm", this.key, nonce(this.counter++));
    return Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
  }
}
export class Opener {
  private counter = 0n;
  constructor(private readonly key: Buffer) {}
  open(sealed: Buffer): Buffer {
    if (sealed.length < 16) throw new Error("Short frame");
    const decipher = createDecipheriv("aes-256-gcm", this.key, nonce(this.counter));
    decipher.setAuthTag(sealed.subarray(sealed.length - 16));
    const plain = Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - 16)), decipher.final()]);
    this.counter++;
    return plain;
  }
}
