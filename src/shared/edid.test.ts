import assert from "node:assert/strict";
import { test } from "node:test";
import { panelKey, physicalIdentity } from "./edid";

function edid({ vendor = "SAM", product = 0x7173, numeric = 0, serial = "" } = {}) {
  const bytes = new Uint8Array(128);
  bytes.set([0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00]);
  const code = [...vendor].reduce((value, letter) => (value << 5) | (letter.charCodeAt(0) - 64), 0);
  bytes[8] = code >> 8;
  bytes[9] = code & 0xff;
  bytes[10] = product & 0xff;
  bytes[11] = product >> 8;
  new DataView(bytes.buffer).setUint32(12, numeric, true);
  if (serial) {
    bytes.set([0, 0, 0, 0xff, 0], 54);
    bytes.set([...`${serial}\n`.padEnd(13, " ")].map((char) => char.charCodeAt(0)).slice(0, 13), 59);
  }
  bytes[127] = (256 - (bytes.subarray(0, 127).reduce((sum, byte) => sum + byte, 0) % 256)) % 256;
  return bytes;
}

test("a serial text names the unit, whatever product code the input gives", () => {
  // The bench Samsung: 7173 on DisplayPort (desktop), 7174 on USB-C (notebook), same serial.
  assert.equal(physicalIdentity(edid({ serial: "HNMX200072" })), "SAM:HNMX200072");
  assert.equal(physicalIdentity(edid({ product: 0x7174, serial: "HNMX200072" })), "SAM:HNMX200072");
  assert.equal(physicalIdentity(edid({ vendor: "AUS", product: 0x278f, serial: "M5LMQS123456" })), "AUS:M5LMQS123456");
  assert.notEqual(physicalIdentity(edid({ serial: "HNMX200072" })), physicalIdentity(edid({ vendor: "AUS", serial: "HNMX200072" })));
});

test("a serial without letters or digits, or a short one, keeps the product code", () => {
  assert.equal(physicalIdentity(edid({ serial: "123456789" })), "SAM7173:123456789");
  assert.equal(physicalIdentity(edid({ serial: "AB12" })), "SAM7173:AB12");
  assert.equal(physicalIdentity(edid({ serial: "ABCDEFGH" })), "SAM7173:ABCDEFGH");
});

test("keys from an earlier version come out as the monitor's key", () => {
  assert.equal(panelKey("SAM7173:HNMX200072"), "SAM:HNMX200072");
  assert.equal(panelKey("SAM7174:HNMX200072"), "SAM:HNMX200072");
  assert.equal(panelKey("SAM:HNMX200072"), "SAM:HNMX200072");
  assert.equal(panelKey("IVM663A:1153600802"), "IVM663A:1153600802");
  assert.equal(panelKey("X"), "X");
});

test("without a serial text, the numeric serial is used", () => {
  assert.equal(physicalIdentity(edid({ vendor: "IVM", product: 0x663a, numeric: 1153600802 })), "IVM663A:1153600802");
});

test("no serial at all, a broken header or a bad checksum gives no identity", () => {
  assert.equal(physicalIdentity(edid()), null);
  const broken = edid({ serial: "X1" });
  broken[0] = 1;
  assert.equal(physicalIdentity(broken), null);
  const checksum = edid({ serial: "X1" });
  checksum[127] = checksum[127]! ^ 1;
  assert.equal(physicalIdentity(checksum), null);
  assert.equal(physicalIdentity(new Uint8Array(64)), null);
});
