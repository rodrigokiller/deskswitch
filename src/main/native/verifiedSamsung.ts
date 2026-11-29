import { isVerifiedSamsungTarget } from "../../shared/monitor";
import { topology } from "./topology";

// The Samsung of the bench, known by the EDID Windows cached for this very connection (no PowerShell, no DDC/CI).
export function isVerifiedSamsung(id: string): boolean {
  const target = topology().find((item) => item.id === id && item.pathKnown);
  return !!target && isVerifiedSamsungTarget(target);
}
