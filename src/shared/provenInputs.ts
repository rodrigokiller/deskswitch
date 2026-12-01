import { inputsFor, type MonitorInputs, type OwnInputs } from "./monitorInputs";
import type { DisplayTarget } from "./monitor";

// Monitors whose real inputs were found on the bench, with the owner watching the screen: codes their own list does
// not advertise. The first time a computer lists one of them, those inputs are saved as its declared inputs. Only
// once: from then on they are the owner's, to rename, add to or remove like any other declared input, and removing
// them is respected.

interface Proven {
  /** The one unit that was tested, by the key from its EDID, and the model it reports. */
  physical: string;
  name: string;
  /** Windows' connection types the tests were made over. */
  connectors: number[];
  inputs: { code: number; label: string; provenAt: number }[];
}

const proven: Proven[] = [
  // A Samsung S27A600U on firmware 1017.0. Its list advertises 1 and 3, inputs it does not have; it answers 15, 27
  // and 5 for DisplayPort, USB-C and HDMI (the first two proven on 29/11/2026, HDMI there and back on 01/12/2026).
  // USB-C carries DisplayPort: Windows reports it as DisplayPort, or as a USB tunnel over USB4 and Thunderbolt.
  {
    physical: "SAM:HNMX200072",
    name: "LS27A600U",
    connectors: [10, 18],
    inputs: [
      { code: 15, label: "DisplayPort", provenAt: Date.UTC(2026, 10, 29, 12) },
      { code: 27, label: "USB-C", provenAt: Date.UTC(2026, 10, 29, 12) },
      { code: 5, label: "HDMI", provenAt: Date.UTC(2026, 11, 1, 12) },
    ],
  },
];

type Listed = Pick<DisplayTarget, "id" | "name" | "physical" | "connector" | "pathKnown">;

/** The inputs proven for this very monitor on this kind of connection, in place of its own list. */
export function provenInputs(target: Pick<Listed, "name" | "physical" | "connector">): OwnInputs | undefined {
  const found = proven.find((item) => item.physical === target.physical && item.name === target.name && item.connectors.includes(target.connector));
  return found && { replace: true, inputs: found.inputs.map(({ code, label, provenAt }) => ({ code, label, seenAt: provenAt })) };
}

/** What to save now: each listed monitor with proven inputs that has none declared and was never given them here. */
export function provenSeeds<Target extends Listed>(targets: Target[], saved: MonitorInputs[], given: string[]): { target: Target; own: OwnInputs }[] {
  return targets.flatMap((target) => {
    const own = target.pathKnown ? provenInputs(target) : undefined;
    return own && !given.includes(target.physical!) && !inputsFor(saved, target) ? [{ target, own }] : [];
  });
}
