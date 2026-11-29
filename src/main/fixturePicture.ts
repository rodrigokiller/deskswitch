import { setTimeout as wait } from "node:timers/promises";
import { imageResult, noLevels, requestImageLevel, verifyImageLevel, type ImageFeature, type ImageLevels, type ImageResult } from "../shared/imageLevels";
import { fixtureTopology } from "./fixture";

// Simulated picture levels: the primary screen has brightness and contrast, the portrait one only brightness, the
// HDR screen above only the Windows SDR brightness, the others none.

const values = new Map<string, ImageLevels>([
  ["fixture:primary", { ...noLevels, brightness: { current: 64, max: 100 }, contrast: { current: 128, max: 255 } }],
  ["fixture:portrait", { ...noLevels, brightness: { current: 40, max: 100 } }],
  ["fixture:top", { ...noLevels, sdr: { current: 60, max: 100 } }],
]);
function present(id: string, name: string) {
  return fixtureTopology().some((target) => target.pathKnown && target.id === id && target.name === name);
}
export function fixturePicture(id: string, name: string): ImageLevels {
  return (present(id, name) && values.get(id)) || { ...noLevels };
}
export async function fixtureSetPicture(id: string, name: string, feature: ImageFeature, value: number): Promise<ImageResult> {
  const before = fixturePicture(id, name)[feature];
  const delivery = requestImageLevel(
    value,
    before,
    () => present(id, name),
    () => {
      if (process.env.DESKSWITCH_FIXTURE_TOPOLOGY !== "unchanged") values.set(id, { ...values.get(id)!, [feature]: { current: value, max: before!.max } });
      return true;
    },
  );
  if (delivery !== "sent") return delivery;
  await wait(100);
  if (!present(id, name)) return imageResult("levelUnverified");
  return verifyImageLevel(value, fixturePicture(id, name)[feature]);
}
