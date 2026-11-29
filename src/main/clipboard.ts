import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { clipMessage, clipboardSettings, defaultClipboard, type ClipMessage, type ClipboardSettings, type ClipboardView } from "../shared/clipboard";
import { ClipAssembly, clipParts } from "./clipboardPack";
import type { ClipEvent } from "./clipboardWorker";

/** The clipboard of this computer (the clipboard process in the app, a stand-in in tests). */
export interface ClipboardSystem {
  start(listener: (event: ClipEvent) => void): void;
  watch(on: boolean): void;
  write(id: string, blob: Uint8Array): void;
  close(): void;
}
export interface ClipboardPeer {
  id: string;
  name: string;
  online: boolean;
  /** It takes copies from paired computers. */
  accepts: boolean;
}
export interface ClipboardHooks {
  peers(): ClipboardPeer[];
  send(peerId: string, message: ClipMessage): boolean;
  /** Bytes still waiting to go out on the connection to that computer. */
  backlog(peerId: string): number;
  publish(view: ClipboardView): void;
}
// A big picture goes out a little at a time, so keyboard and mouse messages on the same connection never wait long.
const backlogLimit = 256 * 1024;
const backlogPollMs = 5;
const arrivalMs = 15_000;
// A copy the other computer never confirms counts as not arrived.
const answerMs = 30_000;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// DeskSwitch Clipboard on this computer: settings in clipboard.json. Sending, every copy made here goes to the paired
// computers that take copies, the newest one replacing any still on its way. Receiving, a copy that arrives whole
// goes on the clipboard, and the sender hears whether it did. Nothing copied before a connection opens is sent.
// close() stops the clipboard process; it tolerates repeated calls.
export class ClipboardService {
  private settings: ClipboardSettings = defaultClipboard;
  private last: ClipboardView["last"] = null;
  private skipped: ClipboardView["skipped"] = null;
  private problem: ClipboardView["problem"] = null;
  private running = false;
  private watching: boolean | null = null;
  private answer: ReturnType<typeof setTimeout> | null = null;
  private generation = 0;
  private outgoing: { id: string; waiting: Set<string>; failed: boolean } | null = null;
  private readonly incoming = new Map<string, { assembly: ClipAssembly; timer: ReturnType<typeof setTimeout> }>();
  private readonly writes = new Map<string, string>();
  private saving: Promise<unknown> = Promise.resolve();
  private closed = false;
  private readonly file: string;

  constructor(
    folder: string,
    private readonly system: ClipboardSystem,
    private readonly hooks: ClipboardHooks,
  ) {
    this.file = join(folder, "clipboard.json");
  }

  async start() {
    try {
      this.settings = clipboardSettings(JSON.parse(await readFile(this.file, "utf8"))) ?? defaultClipboard;
    } catch {}
    if (!this.closed) this.apply();
  }

  view(): ClipboardView {
    return { settings: this.settings, last: this.last, skipped: this.skipped, problem: this.problem };
  }
  /** This computer takes copies: paired computers learn it with the rest of its state. */
  accepts() {
    return this.settings.mode !== "off";
  }

  async update(patch: unknown) {
    const next = clipboardSettings({ ...this.settings, ...(patch && typeof patch === "object" ? patch : {}) });
    if (!next) throw new Error("Invalid clipboard settings");
    await this.persist(next);
    if (next.mode !== "both") this.generation++;
    if (next.mode === "off") for (const peerId of [...this.incoming.keys()]) this.drop(peerId, true);
    this.apply();
    this.publish();
    return this.view();
  }

  message(peerId: string, raw: unknown) {
    if (this.closed) return;
    const message = clipMessage(raw);
    if (!message) return;
    if (message.t === "clip-start") {
      this.drop(peerId, false);
      if (this.settings.mode === "off") return void this.hooks.send(peerId, { t: "clip-done", id: message.id, ok: false });
      this.incoming.set(peerId, { assembly: new ClipAssembly(message), timer: this.arrival(peerId) });
    } else if (message.t === "clip-part") {
      const arriving = this.incoming.get(peerId);
      if (!arriving || arriving.assembly.start.id !== message.id) return;
      const result = arriving.assembly.add(message);
      if (result === null) return this.drop(peerId, true);
      clearTimeout(arriving.timer);
      if (result === "more") return void (arriving.timer = this.arrival(peerId));
      this.incoming.delete(peerId);
      if (!this.running) return void this.hooks.send(peerId, { t: "clip-done", id: message.id, ok: false });
      this.writes.set(message.id, peerId);
      this.system.write(message.id, result);
    } else if (this.outgoing?.id === message.id && this.outgoing.waiting.delete(peerId)) {
      if (!message.ok) this.outgoing.failed = true;
      this.settleOutgoing();
    }
  }

  /** Paired computers came or went, or changed what they take: the clipboard is read only while one takes copies. */
  refresh() {
    this.apply();
  }

  /** A paired computer went away: what it was sending is dropped, and a copy on its way to it did not arrive. */
  peerGone(peerId: string) {
    this.drop(peerId, false);
    if (this.outgoing?.waiting.delete(peerId)) {
      this.outgoing.failed = true;
      this.settleOutgoing();
    }
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.generation++;
    if (this.answer) clearTimeout(this.answer);
    for (const peerId of [...this.incoming.keys()]) this.drop(peerId, false);
    this.system.close();
    this.running = false;
  }

  private apply() {
    if (this.closed) return;
    const needed = this.settings.mode !== "off";
    if (needed && !this.running) {
      this.running = true;
      this.watching = null;
      this.system.start((event) => this.onEvent(event));
    } else if (!needed && this.running) {
      this.running = false;
      this.system.close();
      this.problem = null;
    }
    const watch = this.running && this.settings.mode === "both" && this.hooks.peers().some((peer) => peer.online && peer.accepts);
    if (this.running && watch !== this.watching) this.system.watch(watch);
    this.watching = this.running ? watch : null;
  }

  private onEvent(event: ClipEvent) {
    if (this.closed) return;
    if (event.k === "ready") {
      if (this.problem) {
        this.problem = null;
        this.publish();
      }
    } else if (event.k === "failed") {
      this.running = false;
      this.problem = "clipboard";
      this.publish();
    } else if (event.k === "skipped") {
      if (this.settings.mode !== "both") return;
      this.skipped = { reason: event.reason, at: Date.now() };
      this.publish();
    } else if (event.k === "copied") void this.share(event);
    else {
      const peerId = this.writes.get(event.id);
      this.writes.delete(event.id);
      if (!peerId) return;
      this.hooks.send(peerId, { t: "clip-done", id: event.id, ok: event.ok });
      const name = this.hooks.peers().find((peer) => peer.id === peerId)?.name ?? "";
      this.last = { role: "received", name, kinds: event.kinds, bytes: event.bytes, at: Date.now(), confirmed: event.ok, failed: !event.ok };
      this.publish();
    }
  }

  private async share(event: Extract<ClipEvent, { k: "copied" }>) {
    if (this.settings.mode !== "both") return;
    const targets = this.hooks.peers().filter((peer) => peer.online && peer.accepts);
    if (!targets.length) return;
    const generation = ++this.generation;
    const id = randomUUID();
    const parts = clipParts(id, event.blob);
    this.outgoing = { id, waiting: new Set(targets.map((peer) => peer.id)), failed: false };
    this.skipped = null;
    this.last = { role: "sent", name: targets.map((peer) => peer.name).join(", "), kinds: event.kinds, bytes: event.bytes, at: Date.now(), confirmed: false, failed: false };
    this.publish();
    const current = () => generation === this.generation && !this.closed;
    if (this.answer) clearTimeout(this.answer);
    await Promise.all(
      targets.map(async (peer) => {
        if (!this.hooks.send(peer.id, { t: "clip-start", id, size: event.blob.byteLength, parts: parts.length, kinds: event.kinds })) return this.peerGone(peer.id);
        for (const part of parts) {
          while (current() && this.hooks.backlog(peer.id) > backlogLimit) await wait(backlogPollMs);
          if (!current()) return;
          if (!this.hooks.send(peer.id, part)) return this.peerGone(peer.id);
        }
      }),
    );
    if (!current()) return;
    this.answer = setTimeout(() => {
      if (this.outgoing?.id !== id) return;
      this.outgoing.waiting.clear();
      this.outgoing.failed = true;
      this.settleOutgoing();
    }, answerMs);
  }

  private settleOutgoing() {
    if (!this.outgoing || this.outgoing.waiting.size || this.last?.role !== "sent") return;
    if (this.answer) clearTimeout(this.answer);
    this.answer = null;
    this.last = { ...this.last, confirmed: !this.outgoing.failed, failed: this.outgoing.failed };
    this.outgoing = null;
    this.publish();
  }

  private arrival(peerId: string) {
    return setTimeout(() => this.drop(peerId, true), arrivalMs);
  }

  /** Forgets a copy arriving from that computer; tells it so when it is still there to hear. */
  private drop(peerId: string, tell: boolean) {
    const arriving = this.incoming.get(peerId);
    if (!arriving) return;
    clearTimeout(arriving.timer);
    this.incoming.delete(peerId);
    if (tell) this.hooks.send(peerId, { t: "clip-done", id: arriving.assembly.start.id, ok: false });
  }

  private publish() {
    if (!this.closed) this.hooks.publish(this.view());
  }

  private persist(next: ClipboardSettings) {
    this.settings = next;
    const job = this.saving.then(async () => {
      const temporary = `${this.file}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, JSON.stringify(next), "utf8");
        await rename(temporary, this.file);
      } finally {
        await rm(temporary, { force: true });
      }
    });
    this.saving = job.catch(() => {});
    return job;
  }
}
