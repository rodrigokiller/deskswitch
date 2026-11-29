import { utilityProcess, type UtilityProcess } from "electron";
import { join } from "node:path";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { clipKinds, clipLimits, type ClipItem } from "../shared/clipboard";
import { packClip, unpackClip } from "./clipboardPack";
import type { ClipboardSystem } from "./clipboard";
import type { ClipCommand, ClipEvent } from "./clipboardWorker";

// The clipboard process, started when the clipboard is shared and killed when sharing is turned off or the app ends.
// A process that dies on its own counts as a failure: Settings says so.
export class ProcessClipboard implements ClipboardSystem {
  private worker: UtilityProcess | null = null;
  private listener: ((event: ClipEvent) => void) | null = null;

  start(listener: (event: ClipEvent) => void) {
    this.listener = listener;
    if (this.worker) return;
    const worker = utilityProcess.fork(join(__dirname, "clipboardWorker.js"), [], { serviceName: "DeskSwitch clipboard" });
    worker.on("message", (event: ClipEvent) => this.listener?.(event));
    worker.once("exit", () => {
      if (this.worker !== worker) return;
      this.worker = null;
      this.listener?.({ k: "failed" });
    });
    this.worker = worker;
  }
  watch(on: boolean) {
    this.send({ cmd: "watch", on });
  }
  write(id: string, blob: Uint8Array) {
    this.send({ cmd: "write", id, blob });
  }
  close() {
    const worker = this.worker;
    this.worker = null;
    this.listener = null;
    worker?.kill();
  }
  private send(command: ClipCommand) {
    this.worker?.postMessage(command);
  }
}

// Test instances never read or write the owner's clipboard. With DESKSWITCH_TEST_CLIP=play this stand-in "copies" a
// line of text every 1.5 s while watching (a dozen times at most), and it takes what arrives without touching Windows.
export class ScriptedClipboard implements ClipboardSystem {
  private listener: ((event: ClipEvent) => void) | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private copies = 0;

  constructor(private readonly play: boolean) {}

  start(listener: (event: ClipEvent) => void) {
    this.listener = listener;
    setTimeout(() => this.listener?.({ k: "ready" }), 0);
  }
  watch(on: boolean) {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (!on || !this.play) return;
    this.timer = setInterval(() => {
      if (++this.copies > 12) return this.watch(false);
      const items: ClipItem[] = [{ format: "text", data: new Uint8Array(Buffer.from(`DeskSwitch ${this.copies}`, "utf16le")) }];
      this.listener?.({ k: "copied", kinds: clipKinds(items), bytes: items[0]!.data.length, blob: deflateRawSync(packClip(items)) });
    }, 1_500);
  }
  write(id: string, blob: Uint8Array) {
    let items: ClipItem[] | null = null;
    try {
      items = unpackClip(inflateRawSync(blob, { maxOutputLength: clipLimits.raw }));
    } catch {}
    const ok = !!items?.length;
    setTimeout(() => this.listener?.({ k: "wrote", id, ok, kinds: items ? clipKinds(items) : [], bytes: items?.reduce((sum, item) => sum + item.data.length, 0) ?? 0 }), 0);
  }
  close() {
    this.watch(false);
    this.listener = null;
  }
}
