import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { join } from "node:path";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { newKeyPair, validPublicKey, type KeyPair } from "./crypto";

// This computer's Sync identity, its switch and the computers it paired with, in sync.json under userData.
// The file holds a private key: it never leaves this computer and is written through a temporary file.

export interface PairedPeer {
  id: string;
  name: string;
  staticKey: string;
  pairedAt: number;
}
export interface SyncSettings {
  id: string;
  name: string;
  keys: KeyPair;
  enabled: boolean;
  peers: PairedPeer[];
}

const text = (value: unknown, max: number): value is string => typeof value === "string" && value.length > 0 && value.length <= max;
function valid(value: unknown): value is SyncSettings {
  if (!value || typeof value !== "object") return false;
  const item = value as SyncSettings;
  return (
    text(item.id, 64) &&
    text(item.name, 64) &&
    !!item.keys &&
    validPublicKey(item.keys.publicKey) &&
    text(item.keys.privateKey, 512) &&
    typeof item.enabled === "boolean" &&
    Array.isArray(item.peers) &&
    item.peers.length <= 16 &&
    item.peers.every((peer) => text(peer.id, 64) && text(peer.name, 64) && validPublicKey(peer.staticKey) && Number.isSafeInteger(peer.pairedAt))
  );
}

export class SyncStore {
  private readonly file: string;
  private pending: Promise<unknown> = Promise.resolve();
  constructor(folder: string) {
    this.file = join(folder, "sync.json");
  }

  /** The saved settings, or a new identity (Sync off, no peers) when there is none yet. A damaged file is never overwritten. */
  async load(name = hostname()): Promise<SyncSettings> {
    let content: string;
    try {
      content = await readFile(this.file, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      const created: SyncSettings = { id: randomUUID(), name: name.slice(0, 64) || "DeskSwitch", keys: newKeyPair(), enabled: false, peers: [] };
      await this.save(created);
      return created;
    }
    const parsed = JSON.parse(content);
    if (!valid(parsed)) throw new Error("Invalid sync settings");
    return parsed;
  }

  save(settings: SyncSettings): Promise<void> {
    const next = this.pending.then(async () => {
      if (!valid(settings)) throw new Error("Invalid sync settings");
      const temporary = `${this.file}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, JSON.stringify(settings), "utf8");
        await rename(temporary, this.file);
      } finally {
        await rm(temporary, { force: true });
      }
    });
    this.pending = next.catch(() => {});
    return next;
  }
}
