import type { Reading } from "./monitor";

export type InputDestination = number | "verified-dp" | "verified-usbc";

export function samsungDestination(input: number): "verified-dp" | "verified-usbc" | undefined {
  return input === 15 ? "verified-dp" : input === 27 ? "verified-usbc" : undefined;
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
      const current = validInput(sample) ? sample : null;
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
