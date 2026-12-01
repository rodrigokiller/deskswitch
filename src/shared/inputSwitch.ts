import type { Reading } from "./monitor";

export type VerifiedDestination = "verified-dp" | "verified-usbc" | "verified-hdmi";
export type InputDestination = number | VerifiedDestination;
const verifiedCodes: Record<VerifiedDestination, number> = { "verified-dp": 15, "verified-usbc": 27, "verified-hdmi": 5 };

export function samsungDestination(input: number): VerifiedDestination | undefined {
  return input === 15 ? "verified-dp" : input === 27 ? "verified-usbc" : input === 5 ? "verified-hdmi" : undefined;
}
export function isVerifiedDestination(value: unknown): value is VerifiedDestination {
  return typeof value === "string" && Object.hasOwn(verifiedCodes, value);
}
/** The input code a destination means. */
export function destinationInput(destination: InputDestination): number {
  return typeof destination === "number" ? destination : verifiedCodes[destination];
}

export type InputMappingIssue = "inputConflict" | "inputUnverified";
export type SwitchStatus =
  | "alreadyActive"
  | "switchConfirmed"
  | "reportedOtherInput"
  | "sentUnconfirmed"
  | "deliveryUnknown"
  | "unsupportedInput"
  | "noPorts"
  | "portsUnavailable"
  | InputMappingIssue
  | "missingTarget"
  | "writeFailed";
const readDelays = [5000, 2500, 2500] as const;
export const verifiedSamsungReadDelays = [1500, 2500, 3500, 3500, 2000, 2000, 2500, 2500] as const;
export const verificationWaitMs = readDelays.reduce((total, delay) => total + delay, 0);

/** The input a monitor names in its answer to VCP 0x60: the low byte. The standard gives the input one byte, and
 * some monitors fill the high byte with something else; read whole, their answer would name no input at all. */
export function inputCode(value: number | null): number | null {
  return value === null ? null : value & 0xff;
}
export function validInput(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 255;
}
export function inputMappingIssue({ input, advertised, issue }: Reading): InputMappingIssue | null {
  if (!advertised?.length) return null;
  if (issue || !validInput(input)) return "inputUnverified";
  return advertised.includes(input) ? null : "inputConflict";
}
export function requestSwitch(input: number, before: Reading, sameTarget: () => boolean, send: () => boolean): SwitchStatus {
  if (!sameTarget()) return "missingTarget";
  if (!validInput(input)) return "unsupportedInput";
  const mappingIssue = inputMappingIssue(before);
  if (mappingIssue) return mappingIssue;
  if (before.portsUnavailable) return "portsUnavailable";
  if (!before.advertised?.length) return "noPorts";
  if (!before.advertised.includes(input)) return "unsupportedInput";
  if (!before.issue && before.input === input) return "alreadyActive";
  return send() ? "sentUnconfirmed" : "writeFailed";
}

export async function verifySwitch(
  input: number,
  readFresh: () => number | null | "missingTarget",
  wait: (ms: number) => Promise<void>,
  delays: readonly number[] = readDelays,
  tolerateMissing = false,
): Promise<SwitchStatus> {
  let previous: number | null = null;
  for (const [index, delay] of delays.entries()) {
    await wait(delay);
    try {
      const sample = readFresh();
      if (sample === "missingTarget") return "sentUnconfirmed";
      const code = inputCode(sample);
      const current = validInput(code) ? code : null;
      if (current !== null && current === previous) {
        if (current === input) return "switchConfirmed";
        if (index === delays.length - 1) return "reportedOtherInput";
      }
      if (current !== null || !tolerateMissing) previous = current;
    } catch {
      return "sentUnconfirmed";
    }
  }
  return "sentUnconfirmed";
}
