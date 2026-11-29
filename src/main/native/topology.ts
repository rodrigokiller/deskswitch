import koffi from "koffi";
import { desktopBounds, devModeBytes } from "./desktopMode";
import { randomUUID } from "node:crypto";
import type { DisplayTarget } from "../../shared/monitor";
import { physicalKey } from "./edid";

const user = koffi.load("user32.dll");
const currentSettings = user.func("int __stdcall EnumDisplaySettingsW(str16, uint32_t, void *)");
const getSizes = user.func("int __stdcall GetDisplayConfigBufferSizes(uint32_t, void *, void *)");
const query = user.func("int __stdcall QueryDisplayConfig(uint32_t, void *, void *, void *, void *, void *)");
const getInfo = user.func("int __stdcall DisplayConfigGetDeviceInfo(void *)");
const setInfo = user.func("int __stdcall DisplayConfigSetDeviceInfo(void *)");
const activePaths = 2;
const pathBytes = 72;
const modeBytes = 64;

/** A DISPLAYCONFIG device-info packet for the source (offset 0) or the target (offset 20) of a path. */
function packet(kind: number, size: number, path: Buffer, offset: number) {
  const info = Buffer.alloc(size);
  info.writeUInt32LE(kind >>> 0);
  info.writeUInt32LE(size, 4);
  path.copy(info, 8, offset, offset + 12);
  return info;
}
export function deviceInfo(kind: number, size: number, path: Buffer, offset: number) {
  const info = packet(kind, size, path, offset);
  return getInfo(info) === 0 ? info : null;
}
export function setDeviceInfo(info: Buffer) {
  return setInfo(info) === 0;
}
export function targetPacket(kind: number, size: number, path: Buffer) {
  return packet(kind, size, path, 20);
}
export function wide(buffer: Buffer | null, start: number, end?: number): string {
  return buffer?.toString("utf16le", start, end).split("\0")[0] ?? "";
}

/** The active paths and their modes, retried while the topology changes under the query. */
function queryPaths(): { paths: Buffer[]; modes: Buffer } {
  for (let attempt = 0; attempt < 4; attempt++) {
    const count = Buffer.alloc(4),
      modeCount = Buffer.alloc(4);
    const status = getSizes(activePaths, count, modeCount);
    if (status !== 0) throw new Error(`GetDisplayConfigBufferSizes: ${status}`);
    if (!count.readUInt32LE()) return { paths: [], modes: Buffer.alloc(0) };
    const paths = Buffer.alloc(pathBytes * count.readUInt32LE()),
      modes = Buffer.alloc(modeBytes * modeCount.readUInt32LE());
    const result = query(activePaths, count, paths, modeCount, modes, null);
    if (result === 122) continue;
    if (result !== 0) throw new Error(`QueryDisplayConfig: ${result}`);
    return { paths: Array.from({ length: count.readUInt32LE() }, (_, index) => paths.subarray(index * pathBytes, (index + 1) * pathBytes)), modes };
  }
  throw new Error("QueryDisplayConfig: 122");
}
export function devicePathOf(path: Buffer) {
  return wide(deviceInfo(2, 420, path, 20), 164);
}
/** The active path whose monitor has this device path, or null. */
export function pathFor(id: string): Buffer | null {
  return queryPaths().paths.find((path) => devicePathOf(path).toLowerCase() === id.toLowerCase()) ?? null;
}

// HDR on in Windows. Windows 11 24H2 reports the active color mode (2 = HDR); older builds only have the advanced
// color flag, which newer builds also raise for SDR with automatic color management.
export function hdrOn(path: Buffer) {
  const mode = deviceInfo(15, 36, path, 20);
  if (mode) return mode.readUInt32LE(32) === 2;
  const color = deviceInfo(9, 32, path, 20);
  return !!color && ((color.readUInt32LE(20) >> 1) & 1) === 1;
}

export function topology(): DisplayTarget[] {
  const { paths, modes } = queryPaths();
  const targets: DisplayTarget[] = [];
  for (const path of paths) {
    const source = wide(deviceInfo(1, 84, path, 0), 20);
    const device = deviceInfo(2, 420, path, 20),
      devicePath = wide(device, 164);
    const offset = path.readUInt32LE(12) * modeBytes;
    const sourceBounds =
      offset + modeBytes <= modes.length && modes.readUInt32LE(offset) === 1
        ? { width: modes.readUInt32LE(offset + 16), height: modes.readUInt32LE(offset + 20), x: modes.readInt32LE(offset + 28), y: modes.readInt32LE(offset + 32) }
        : null;
    const denominator = path.readUInt32LE(52);
    const mode = Buffer.alloc(devModeBytes);
    mode.writeUInt16LE(devModeBytes, 68);
    const rotation = path.readUInt32LE(40);
    const current = source && currentSettings(source, 0xffffffff, mode) ? desktopBounds(mode) : null;
    const physical = devicePath ? physicalKey(devicePath) : null;
    // With HDR on, DDC/CI brightness often stops moving the backlight; the SDR brightness of Windows takes over.
    const hdr = hdrOn(path);
    targets.push({
      id: devicePath || randomUUID(),
      pathKnown: !!devicePath,
      name: wide(device, 36, 164),
      source,
      connector: path.readUInt32LE(36),
      rotation,
      hz: denominator ? path.readUInt32LE(48) / denominator : null,
      bounds: current ?? (rotation === 1 || rotation === 3 ? sourceBounds : null),
      ...(physical ? { physical } : {}),
      ...(hdr ? { hdr: true as const } : {}),
    });
  }
  const ids = new Set<string>();
  const duplicates = new Set<string>();
  for (const target of targets) {
    if (ids.has(target.id)) duplicates.add(target.id);
    ids.add(target.id);
  }
  return targets.map((target) => (duplicates.has(target.id) ? { ...target, pathKnown: false, id: randomUUID() } : target));
}
