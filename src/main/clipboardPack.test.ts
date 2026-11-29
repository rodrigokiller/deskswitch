import assert from "node:assert/strict";
import { test } from "node:test";
import { clipLimits, clipMessage, clipboardSettings, type ClipItem } from "../shared/clipboard";
import { ClipAssembly, clipParts, packClip, trimFormat, unpackClip, withTerminator, withoutPicture } from "./clipboardPack";

const text = (value: string) => new Uint8Array(Buffer.from(value + "\0", "utf16le"));

test("text formats end at their terminator; packing keeps every format and refuses anything out of shape", () => {
  assert.equal(Buffer.from(trimFormat("text", new Uint8Array([...text("olá"), 0x41, 0, 0x42, 0]))).toString("utf16le"), "olá");
  assert.equal(Buffer.from(trimFormat("html", new Uint8Array([0x3c, 0x62, 0x3e, 0, 0x99]))).toString(), "<b>");
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 1]);
  assert.deepEqual(trimFormat("png", png), png);
  assert.deepEqual([...withTerminator("text", trimFormat("text", text("a")))], [...text("a")]);
  assert.deepEqual([...withTerminator("rtf", new Uint8Array([0x7b]))], [0x7b, 0]);
  assert.deepEqual([...withTerminator("png", png)], [...png]);
  const items: ClipItem[] = [
    { format: "text", data: trimFormat("text", text("Olá, notebook")) },
    { format: "html", data: new Uint8Array(Buffer.from("<b>Olá</b>")) },
    { format: "png", data: png },
  ];
  const packed = packClip(items);
  assert.deepEqual(
    unpackClip(packed)?.map((item) => [item.format, Buffer.from(item.data).toString("hex")]),
    items.map((item) => [item.format, Buffer.from(item.data).toString("hex")]),
  );
  assert.equal(unpackClip(packed.subarray(0, packed.length - 1)), null);
  assert.equal(unpackClip(Buffer.concat([packed, Buffer.from([0])])), null);
  assert.equal(unpackClip(packClip([items[0]!, items[0]!])), null);
  const unknown = Buffer.from(packed);
  unknown[1] = 9;
  assert.equal(unpackClip(unknown), null);
  assert.equal(unpackClip(new Uint8Array()), null);
  assert.deepEqual(
    withoutPicture([...items, { format: "dib", data: png }])?.map((item) => item.format),
    ["text", "html", "png"],
  );
  assert.deepEqual(
    withoutPicture(items)?.map((item) => item.format),
    ["text", "html"],
  );
  assert.equal(withoutPicture(items.slice(0, 2)), null);
});

test("a copy in parts comes back whole, in order, at the announced size; anything else is refused", () => {
  const blob = Buffer.alloc(clipLimits.part * 2 + 10, 7);
  blob[0] = 1;
  const parts = clipParts("c1", blob);
  assert.equal(parts.length, 3);
  const start = clipMessage({ t: "clip-start", id: "c1", size: blob.length, parts: 3, kinds: ["image"] });
  assert.ok(start && start.t === "clip-start");
  const assembly = new ClipAssembly(start);
  assert.equal(assembly.add(clipMessage(parts[0]) as never), "more");
  assert.equal(assembly.add(clipMessage(parts[1]) as never), "more");
  assert.deepEqual(assembly.add(clipMessage(parts[2]) as never), blob);

  const skipping = new ClipAssembly(start);
  assert.equal(skipping.add(parts[1]!), null);
  const short = new ClipAssembly({ ...start, size: blob.length + 1 });
  short.add(parts[0]!);
  short.add(parts[1]!);
  assert.equal(short.add(parts[2]!), null);

  assert.equal(clipMessage({ t: "clip-start", id: "c1", size: blob.length, parts: 2, kinds: ["image"] }), null);
  assert.equal(clipMessage({ t: "clip-start", id: "c1", size: clipLimits.wire + 1, parts: Math.ceil((clipLimits.wire + 1) / clipLimits.part), kinds: ["text"] }), null);
  assert.equal(clipMessage({ t: "clip-start", id: "c 1", size: 10, parts: 1, kinds: ["text"] }), null);
  assert.equal(clipMessage({ t: "clip-start", id: "c1", size: 10, parts: 1, kinds: ["file"] }), null);
  assert.equal(clipMessage({ t: "clip-part", id: "c1", n: 0, data: "x".repeat(clipLimits.part * 2) }), null);
  assert.deepEqual(clipMessage({ t: "clip-done", id: "c1", ok: true }), { t: "clip-done", id: "c1", ok: true });
  assert.deepEqual(clipboardSettings({ mode: "receive", extra: 1 }), { mode: "receive" });
  assert.equal(clipboardSettings({ mode: "always" }), null);
});
