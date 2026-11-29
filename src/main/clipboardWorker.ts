import { deflateRawSync, inflateRawSync } from "node:zlib";
import { clipKinds, clipLimits, type ClipItem, type ClipKind, type ClipSkip } from "../shared/clipboard";
import { packClip, unpackClip, withoutPicture } from "./clipboardPack";
import type { NativeClipboard } from "./native/clipboard";

// The clipboard process: watches the Windows clipboard and writes the copies paired computers send, so reading a big
// picture, packing and compressing it never hold up the window or the main process. It owns a message-only window
// for writing and pumps it; a change it made itself is never reported as a copy.

export type ClipCommand = { cmd: "watch"; on: boolean } | { cmd: "write"; id: string; blob: Uint8Array };
export type ClipEvent =
  | { k: "ready" }
  | { k: "failed" }
  | { k: "copied"; kinds: ClipKind[]; bytes: number; blob: Uint8Array }
  | { k: "skipped"; reason: ClipSkip }
  | { k: "wrote"; id: string; ok: boolean; kinds: ClipKind[]; bytes: number };

const pumpMs = 50;
const checkEvery = 5;
// Programs often put a copy on the clipboard in several steps: read once it has been still for a moment.
const settleMs = 150;

const post = (event: ClipEvent) => process.parentPort.postMessage(event);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let board: NativeClipboard | null = null;
let watching = false;
let seen = 0;
let changedAt = 0;
let ticks = 0;
let busy = false;

/** Packs and compresses a copy; drops pictures until it fits the network limit. */
function compress(items: ClipItem[]): { items: ClipItem[]; blob: Buffer } | null {
  let current: ClipItem[] | null = items;
  while (current?.length) {
    const blob = deflateRawSync(packClip(current), { level: 3 });
    if (blob.length <= clipLimits.wire) return { items: current, blob };
    current = withoutPicture(current);
  }
  return null;
}

async function readCopy(sequence: number) {
  busy = true;
  try {
    let read = null;
    // Another program may still hold the clipboard open for a moment.
    for (let attempt = 0; attempt < 6 && !read; attempt++) {
      if (attempt) await wait(25);
      read = board?.read() ?? null;
    }
    if (!read || board?.sequence() !== sequence) return;
    if (read.private) return post({ k: "skipped", reason: "private" });
    if (!read.items.length) return read.files ? post({ k: "skipped", reason: "files" }) : undefined;
    const packed = compress(read.items);
    if (!packed) return post({ k: "skipped", reason: "large" });
    const bytes = packed.items.reduce((sum, item) => sum + item.data.length, 0);
    post({ k: "copied", kinds: clipKinds(packed.items), bytes, blob: packed.blob });
  } finally {
    busy = false;
  }
}

async function write(id: string, blob: Uint8Array) {
  const fail = () => post({ k: "wrote", id, ok: false, kinds: [], bytes: 0 });
  let items: ClipItem[] | null = null;
  try {
    items = unpackClip(inflateRawSync(blob, { maxOutputLength: clipLimits.raw + 1024 }));
  } catch {}
  if (!items || !board) return fail();
  let ok = false;
  for (let attempt = 0; attempt < 6 && !ok; attempt++) {
    if (attempt) await wait(25);
    ok = board.write(items);
  }
  // Whatever this write did to the sequence is this process's own doing.
  seen = board.sequence();
  changedAt = 0;
  post({ k: "wrote", id, ok, kinds: clipKinds(items), bytes: items.reduce((sum, item) => sum + item.data.length, 0) });
}

function tick() {
  if (!board) return;
  board.pump();
  if (!watching || busy || ++ticks % checkEvery) return;
  const sequence = board.sequence();
  if (sequence === seen) {
    if (changedAt && Date.now() - changedAt >= settleMs) {
      changedAt = 0;
      void readCopy(sequence);
    }
    return;
  }
  seen = sequence;
  changedAt = Date.now();
}

async function start() {
  try {
    const { NativeClipboard } = await import("./native/clipboard");
    board = new NativeClipboard();
    seen = board.sequence();
    setInterval(tick, pumpMs);
    post({ k: "ready" });
  } catch {
    post({ k: "failed" });
    process.exit(1);
  }
}

process.parentPort.on("message", ({ data }: { data: ClipCommand }) => {
  if (data.cmd === "watch") {
    // What was copied before watching began stays here.
    if (data.on && !watching && board) seen = board.sequence();
    watching = data.on;
    changedAt = 0;
  } else if (data.cmd === "write") void write(data.id, data.blob);
});
void start();
