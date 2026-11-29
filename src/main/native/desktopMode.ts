import type { Bounds } from "../../shared/monitor";

export const devModeBytes = 220;
export function desktopBounds(mode: Buffer): Bounds | null {
  const required = 0x20 | 0x80000 | 0x100000;
  if (mode.length < devModeBytes || (mode.readUInt32LE(72) & required) !== required) return null;
  const width = mode.readUInt32LE(172),
    height = mode.readUInt32LE(176);
  return width && height ? { x: mode.readInt32LE(76), y: mode.readInt32LE(80), width, height } : null;
}
