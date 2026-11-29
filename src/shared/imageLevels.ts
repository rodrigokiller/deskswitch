/** Brightness and contrast go over DDC/CI to the monitor; SDR brightness is the Windows setting for HDR screens. */
export const ddcFeatures = ["brightness", "contrast"] as const;
export const imageFeatures = [...ddcFeatures, "sdr"] as const;
export type DdcFeature = (typeof ddcFeatures)[number];
export type ImageFeature = (typeof imageFeatures)[number];
export interface ImageLevel {
  current: number;
  max: number;
}
export type ImageLevels = Record<ImageFeature, ImageLevel | null>;
export type ImageStatus = "levelConfirmed" | "levelDifferent" | "levelUnverified" | "levelUnreadable" | "levelRange" | "missingTarget" | "writeFailed" | "deliveryUnknown";
export interface ImageResult {
  status: ImageStatus;
  level: ImageLevel | null;
}
export const noLevels: ImageLevels = { brightness: null, contrast: null, sdr: null };

export function isImageFeature(value: unknown): value is ImageFeature {
  return value === "brightness" || value === "contrast" || value === "sdr";
}
export function isDdcFeature(feature: ImageFeature): feature is DdcFeature {
  return feature !== "sdr";
}
export function isLevelValue(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffff;
}
export function measuredLevel(current: number, max: number): ImageLevel | null {
  return isLevelValue(current) && isLevelValue(max) && max > 0 && current <= max ? { current, max } : null;
}
export function imageResult(status: ImageStatus, level: ImageLevel | null = null): ImageResult {
  return { status, level };
}
export function requestImageLevel(wanted: number, before: ImageLevel | null, sameTarget: () => boolean, send: () => boolean): ImageResult | "sent" {
  if (!sameTarget()) return imageResult("missingTarget");
  if (!before) return imageResult("levelUnreadable");
  if (!isLevelValue(wanted) || wanted > before.max) return imageResult("levelRange", before);
  if (wanted === before.current) return imageResult("levelConfirmed", before);
  return send() ? "sent" : imageResult("writeFailed");
}
export function verifyImageLevel(wanted: number, observed: ImageLevel | null): ImageResult {
  if (!observed) return imageResult("levelUnverified");
  return imageResult(observed.current === wanted ? "levelConfirmed" : "levelDifferent", observed);
}

// Windows keeps the SDR white level in thousandths of 80 nits; its slider runs 0 to 100 over 80 to 480 nits.
export const sdrMax = 100;
export function sdrSlider(whiteLevel: number): number {
  return Math.min(sdrMax, Math.max(0, Math.round((whiteLevel - 1000) / 50)));
}
export function sdrWhiteLevel(slider: number): number {
  return 1000 + 50 * Math.min(sdrMax, Math.max(0, Math.round(slider)));
}

/** The same share of each monitor's range, for one control that moves several monitors together. */
export function shareOf(percent: number, level: ImageLevel): number {
  return Math.min(level.max, Math.max(0, Math.round((percent / 100) * level.max)));
}
export function percentOf(levels: ImageLevel[]): number | null {
  if (!levels.length) return null;
  return Math.round(levels.reduce((sum, level) => sum + (level.current / level.max) * 100, 0) / levels.length);
}
