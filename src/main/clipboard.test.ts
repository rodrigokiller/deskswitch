import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { ClipboardService, type ClipboardSystem } from "./clipboard";
import type { ClipEvent } from "./clipboardWorker";
import { clipKinds, clipLimits, type ClipItem, type ClipboardMode as ClipMode } from "../shared/clipboard";
import { packClip, unpackClip } from "./clipboardPack";

const settle = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));

class TestClipboard implements ClipboardSystem {
  listener: ((event: ClipEvent) => void) | null = null;
  watching = false;
  written: ClipItem[][] = [];
  refuse = false;
  start(listener: (event: ClipEvent) => void) {
    this.listener = listener;
  }
  watch(on: boolean) {
    this.watching = on;
  }
  write(id: string, blob: Uint8Array) {
    const items = unpackClip(inflateRawSync(blob))!;
    if (!this.refuse) this.written.push(items);
    queueMicrotask(() => this.listener?.({ k: "wrote", id, ok: !this.refuse, kinds: clipKinds(items), bytes: 1 }));
  }
  close() {
    this.listener = null;
  }
  copy(items: ClipItem[], blob = deflateRawSync(packClip(items))) {
    this.listener?.({ k: "copied", kinds: clipKinds(items), bytes: 1, blob });
  }
}

// A desktop and a notebook, wired by memory as a Sync session would.
async function pair(notebookMode: ClipMode = "receive", claimsToAccept = false) {
  const folders = await Promise.all([mkdtemp(join(tmpdir(), "ds-clip-a-")), mkdtemp(join(tmpdir(), "ds-clip-b-"))]);
  const boards = { desktop: new TestClipboard(), notebook: new TestClipboard() };
  let online = true;
  let backlog = 0;
  const sent: string[] = [];
  // eslint-disable-next-line prefer-const
  let desktop: ClipboardService, notebook: ClipboardService;
  const hooks = (self: "desktop" | "notebook") => ({
    peers: () => (self === "desktop" ? [{ id: "nb", name: "Notebook", online, accepts: claimsToAccept || notebook.accepts() }] : [{ id: "pc", name: "Desktop", online, accepts: desktop.accepts() }]),
    send: (_peer: string, message: { t: string }) => {
      if (!online) return false;
      if (self === "desktop") sent.push(message.t);
      queueMicrotask(() => (self === "desktop" ? notebook : desktop).message(self === "desktop" ? "pc" : "nb", message));
      return true;
    },
    backlog: () => backlog,
    publish: () => {},
  });
  desktop = new ClipboardService(folders[0]!, boards.desktop, hooks("desktop"));
  notebook = new ClipboardService(folders[1]!, boards.notebook, hooks("notebook"));
  await desktop.start();
  await notebook.start();
  await desktop.update({ mode: "both" });
  await notebook.update({ mode: notebookMode });
  desktop.refresh();
  return {
    desktop,
    notebook,
    boards,
    sent,
    setBacklog: (value: number) => void (backlog = value),
    drop: () => {
      online = false;
      desktop.peerGone("nb");
      notebook.peerGone("pc");
    },
    cleanup: async () => {
      desktop.close();
      notebook.close();
      await Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true })));
    },
  };
}

test("a copy on the desktop arrives whole on the notebook's clipboard, and the desktop hears it did", async () => {
  const { desktop, notebook, boards, cleanup } = await pair();
  assert.equal(boards.desktop.watching, true);
  assert.equal(boards.notebook.watching, false);
  const picture = randomBytes(clipLimits.part * 2 + 100);
  const items: ClipItem[] = [
    { format: "text", data: new Uint8Array(Buffer.from("Olá", "utf16le")) },
    { format: "png", data: picture },
  ];
  boards.desktop.copy(items);
  assert.equal(desktop.view().last?.confirmed, false);
  await settle();
  assert.equal(boards.notebook.written.length, 1);
  assert.deepEqual(
    boards.notebook.written[0]!.map((item) => Buffer.from(item.data).toString("hex")),
    items.map((item) => Buffer.from(item.data).toString("hex")),
  );
  assert.deepEqual(desktop.view().last, { ...desktop.view().last!, role: "sent", name: "Notebook", kinds: ["text", "image"], confirmed: true, failed: false });
  assert.deepEqual(notebook.view().last, { ...notebook.view().last!, role: "received", name: "Desktop", confirmed: true });
  await cleanup();
});

test("a computer that takes no copies gets none; one that refuses or drops makes the copy fail; private copies stay", async () => {
  const off = await pair("off");
  // Nobody takes copies: the clipboard is not even read.
  assert.equal(off.boards.desktop.watching, false);
  off.boards.desktop.copy([{ format: "text", data: new Uint8Array([0x41, 0]) }]);
  await settle();
  assert.deepEqual(off.sent, []);
  assert.equal(off.desktop.view().last, null);
  off.boards.desktop.listener?.({ k: "skipped", reason: "private" });
  assert.equal(off.desktop.view().skipped?.reason, "private");
  await off.cleanup();

  // It said it takes copies, then turned them off before this one arrived.
  const refused = await pair("off", true);
  refused.boards.desktop.copy([{ format: "text", data: new Uint8Array([0x41, 0]) }]);
  await settle();
  assert.deepEqual(refused.boards.notebook.written, []);
  assert.equal(refused.desktop.view().last?.failed, true);
  await refused.cleanup();

  const dropped = await pair();
  dropped.setBacklog(clipLimits.part * 4);
  dropped.boards.desktop.copy([{ format: "png", data: randomBytes(clipLimits.part * 3) }]);
  await settle();
  dropped.drop();
  dropped.setBacklog(0);
  await settle();
  assert.deepEqual(dropped.boards.notebook.written, []);
  assert.equal(dropped.desktop.view().last?.failed, true);
  await dropped.cleanup();
});

test("a newer copy replaces one still on its way", async () => {
  const { desktop, boards, setBacklog, cleanup } = await pair();
  setBacklog(clipLimits.part * 4);
  boards.desktop.copy([{ format: "png", data: randomBytes(clipLimits.part * 3) }]);
  await settle();
  boards.desktop.copy([{ format: "text", data: new Uint8Array(Buffer.from("novo", "utf16le")) }]);
  setBacklog(0);
  await settle(60);
  assert.equal(boards.notebook.written.length, 1);
  assert.equal(Buffer.from(boards.notebook.written[0]![0]!.data).toString("utf16le"), "novo");
  assert.equal(desktop.view().last?.confirmed, true);
  await cleanup();
});
