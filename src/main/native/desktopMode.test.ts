import assert from "node:assert/strict";
import { test } from "node:test";
import { desktopBounds, devModeBytes } from "./desktopMode";
test("desktop rectangles preserve oriented dimensions and negative coordinates without a second rotation", () => {
  const mode = Buffer.alloc(devModeBytes);
  mode.writeUInt32LE(0x180020, 72);
  mode.writeInt32LE(-1080, 76);
  mode.writeInt32LE(-499, 80);
  for (const [width, height] of [
    [1080, 1920],
    [1920, 1080],
  ] as const) {
    mode.writeUInt32LE(width, 172);
    mode.writeUInt32LE(height, 176);
    assert.deepEqual(desktopBounds(mode), { width, height, x: -1080, y: -499 });
  }
  mode.writeUInt32LE(0x180000, 72);
  assert.equal(desktopBounds(mode), null);
  assert.equal(desktopBounds(Buffer.alloc(10)), null);
});
