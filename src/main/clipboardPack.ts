import { clipFormats, clipLimits, partCount, type ClipFormat, type ClipItem, type ClipMessage } from "../shared/clipboard";

// How a copy travels: its formats trimmed and packed into one buffer, compressed elsewhere, and split into parts that
// are put back together on the other computer. Shared by the main process and the clipboard process.

/** Text formats end at their terminator; Windows hands back memory rounded up past it. */
export function trimFormat(format: ClipFormat, data: Uint8Array): Uint8Array {
  if (format === "text") {
    for (let index = 0; index + 1 < data.length; index += 2) if (!data[index] && !data[index + 1]) return data.subarray(0, index);
    return data.subarray(0, data.length - (data.length % 2));
  }
  if (format === "html" || format === "rtf") {
    const end = data.indexOf(0);
    return end < 0 ? data : data.subarray(0, end);
  }
  return data;
}

/** The terminator a text format needs back on the clipboard. */
export function withTerminator(format: ClipFormat, data: Uint8Array): Buffer {
  const end = format === "text" ? 2 : format === "html" || format === "rtf" ? 1 : 0;
  return Buffer.concat([Buffer.from(data.buffer, data.byteOffset, data.byteLength), Buffer.alloc(end)]);
}

/** The copy without its largest picture format, the bitmap first; null when no picture is left to drop. */
export function withoutPicture(items: ClipItem[]): ClipItem[] | null {
  for (const format of ["dib", "png"] as const) if (items.some((item) => item.format === format)) return items.filter((item) => item.format !== format);
  return null;
}

/** Count, then for each format its index in clipFormats, its length and its bytes. */
export function packClip(items: ClipItem[]): Buffer {
  const parts: Buffer[] = [Buffer.from([items.length])];
  for (const item of items) {
    const head = Buffer.alloc(5);
    head.writeUInt8(clipFormats.indexOf(item.format));
    head.writeUInt32BE(item.data.length, 1);
    parts.push(head, Buffer.from(item.data.buffer, item.data.byteOffset, item.data.byteLength));
  }
  return Buffer.concat(parts);
}

/** The formats of a packed copy, or null when anything is out of shape: unknown or repeated format, wrong length. */
export function unpackClip(data: Uint8Array): ClipItem[] | null {
  const buffer = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  if (!buffer.length) return null;
  const count = buffer.readUInt8(0);
  if (!count || count > clipFormats.length) return null;
  const items: ClipItem[] = [];
  let offset = 1;
  for (let index = 0; index < count; index++) {
    if (offset + 5 > buffer.length) return null;
    const format = clipFormats[buffer.readUInt8(offset)];
    const length = buffer.readUInt32BE(offset + 1);
    offset += 5;
    if (!format || items.some((item) => item.format === format) || offset + length > buffer.length) return null;
    items.push({ format, data: buffer.subarray(offset, offset + length) });
    offset += length;
  }
  return offset === buffer.length ? items : null;
}

/** A copy arriving in parts, in order. add() answers the whole copy on the last part, "more" before it, null on a mismatch. */
export class ClipAssembly {
  private readonly chunks: Buffer[] = [];
  private received = 0;
  constructor(readonly start: Extract<ClipMessage, { t: "clip-start" }>) {}
  add(part: Extract<ClipMessage, { t: "clip-part" }>): Buffer | "more" | null {
    if (part.id !== this.start.id || part.n !== this.chunks.length) return null;
    const chunk = Buffer.from(part.data, "base64");
    const last = part.n === this.start.parts - 1;
    // Every part is full but the last, and together they make exactly the announced size.
    if (!chunk.length || (!last && chunk.length !== clipLimits.part) || this.received + chunk.length > this.start.size) return null;
    this.chunks.push(chunk);
    this.received += chunk.length;
    if (!last) return "more";
    return this.received === this.start.size ? Buffer.concat(this.chunks) : null;
  }
}

/** The parts of a compressed copy, ready to send. */
export function clipParts(id: string, blob: Uint8Array): Extract<ClipMessage, { t: "clip-part" }>[] {
  const buffer = Buffer.from(blob.buffer, blob.byteOffset, blob.byteLength);
  return Array.from({ length: partCount(buffer.length) }, (_, n) => ({
    t: "clip-part" as const,
    id,
    n,
    data: buffer.subarray(n * clipLimits.part, (n + 1) * clipLimits.part).toString("base64"),
  }));
}
