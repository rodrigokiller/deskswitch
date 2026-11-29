import { createHash } from "node:crypto";

export function decodeEdid(raw: Buffer) {
  if (raw.length < 128) throw new Error("Missing base EDID");
  const descriptors = new Map<number, string>();
  for (let offset = 54; offset <= 108; offset += 18) {
    if (raw.readUIntBE(offset, 3) !== 0) continue;
    const text = raw.toString("ascii", offset + 5, offset + 18);
    descriptors.set(raw[offset + 3]!, text.split(/[\n\0]/)[0]!.trim());
  }
  const blocks = [];
  for (let offset = 0; offset < raw.length; offset += 128) {
    const bytes = raw.subarray(offset, offset + 128);
    blocks.push({ index: offset / 128, tag: bytes[0], hex: bytes.toString("hex"), checksumOK: bytes.length === 128 && bytes.reduce((sum, byte) => sum + byte, 0) % 256 === 0 });
  }
  const vendor = raw.readUInt16BE(8);
  const extensions = raw[126]!;
  return {
    valid: raw.toString("hex", 0, 8) === "00ffffffffffff00" && raw.length === 128 * (1 + extensions) && blocks.every((block) => block.checksumOK),
    manufacturer: [10, 5, 0].map((shift) => String.fromCharCode(64 + ((vendor >> shift) & 31))).join(""),
    product: raw.readUInt16LE(10),
    numericSerial: raw.readUInt32LE(12),
    serialText: descriptors.get(0xff),
    name: descriptors.get(0xfc),
    edidVersion: `${raw[18]}.${raw[19]}`,
    week: raw[16],
    year: 1990 + raw[17]!,
    extensions,
    blocks,
    sha256: createHash("sha256").update(raw).digest("hex"),
  };
}

export function listsVcp(caps: string | null, feature: number) {
  const section = /\bvcp\s*\(((?:[^()]|\([^()]*\))*)\)/i.exec(caps ?? "")?.[1];
  if (!section) return null;
  const top = section
    .replace(/\([^()]*\)/g, " ")
    .trim()
    .toLowerCase();
  return top.split(/\s+/).includes(feature.toString(16).padStart(2, "0"));
}
