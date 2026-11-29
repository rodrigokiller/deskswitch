import { sdrMax, sdrSlider, sdrWhiteLevel, type ImageLevel } from "../../shared/imageLevels";
import { deviceInfo, hdrOn, pathFor, setDeviceInfo, targetPacket } from "./topology";

// SDR content brightness of an HDR screen, the slider under Settings → Display → HDR. Reading uses the documented
// DISPLAYCONFIG_DEVICE_INFO_GET_SDR_WHITE_LEVEL (11). Windows has no documented setter; the undocumented type
// 0xFFFFFFEE with the level and a "final value" byte is the one community tools rely on (Twinkle Tray, MIT, among
// them). Each write is read back, so a Windows build that ignores it shows up as an unconfirmed level.
const setSdrWhiteLevel = 0xffffffee;

/** The SDR brightness on the Windows 0 to 100 scale, or null when the screen is not in HDR or Windows did not answer. */
export function readSdr(id: string): ImageLevel | null {
  const path = pathFor(id);
  if (!path || !hdrOn(path)) return null;
  const info = deviceInfo(11, 24, path, 20);
  return info ? { current: sdrSlider(info.readUInt32LE(20)), max: sdrMax } : null;
}

export function sendSdr(id: string, value: number): boolean {
  const path = pathFor(id);
  if (!path || !hdrOn(path)) return false;
  // Header (20 bytes), the level (4) and the final-value flag (1), padded to 28 like the C struct.
  const info = targetPacket(setSdrWhiteLevel, 28, path);
  info.writeUInt32LE(sdrWhiteLevel(value), 20);
  info.writeUInt8(1, 24);
  return setDeviceInfo(info);
}
