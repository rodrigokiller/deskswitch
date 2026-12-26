import { validInput } from "./inputSwitch";
import { validAliasText } from "./monitorAlias";
import type { DisplayTarget, InventoryEntry } from "./monitor";
import { entryInputs } from "./monitorInputs";

export interface InputComputer {
  path: string;
  model: string;
  connector: number;
  input: number;
  computer: string;
}

export function inputComputerKey(target: DisplayTarget) {
  return JSON.stringify([target.id.toLowerCase(), target.name, target.connector]);
}

export function isInputComputer(value: unknown): value is InputComputer {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<InputComputer>;
  return (
    typeof item.path === "string" &&
    !!item.path.trim() &&
    item.path.length <= 512 &&
    typeof item.model === "string" &&
    !!item.model.trim() &&
    item.model.length <= 128 &&
    Number.isInteger(item.connector) &&
    validInput(item.input) &&
    validAliasText(item.computer) &&
    !!item.computer &&
    item.computer.trim() === item.computer
  );
}

export function availableComputerInputs(entry: InventoryEntry): number[] {
  if (!entry.online || !entry.target.pathKnown || !entry.target.name) return [];
  const fixed = entryInputs(entry);
  return fixed.issue ? [] : fixed.ports;
}

/** The input a monitor is confirmed to show now, among those that can carry a computer, or null. */
export function shownInput(entry: InventoryEntry): number | null {
  const input = entry.reading?.input;
  if (entry.stale || entry.pendingInput !== null || entry.reading?.issue || input == null || !availableComputerInputs(entry).includes(input)) return null;
  return input;
}

export function visibleComputer(entry: InventoryEntry, assignments: InputComputer[]): string | undefined {
  const input = shownInput(entry);
  return input === null ? undefined : computerForInput(entry.target, input, assignments);
}

/** A screen whose confirmed input still has no computer, on a desk where computers are told apart (one is paired, or
 * some input already carries a name): worth asking whose picture it is. */
export function asksOwner(entry: InventoryEntry, assignments: InputComputer[], paired: boolean): boolean {
  const input = shownInput(entry);
  return input !== null && (paired || assignments.length > 0) && !computerForInput(entry.target, input, assignments);
}

interface GuessPeer {
  online: boolean;
  state: { monitors: { physical: string }[] } | null;
}
/** Whose picture a monitor most likely shows, to offer as the first answer: this computer, when some computer is paired
 * and none of the connected ones reaches that monitor. Only a suggestion: nothing is saved until the owner picks it.
 * Without the physical key the monitor cannot be matched across computers. A name a paired computer gave to an input
 * needs no guess: it already counts here. */
export function likelyOwner(physical: string | undefined, me: string, peers: GuessPeer[]): string | null {
  if (!physical || !me || !peers.length) return null;
  return peers.some((peer) => peer.online && peer.state?.monitors.some((monitor) => monitor.physical === physical)) ? null : me;
}

export function computerForInput(target: DisplayTarget, input: number, assignments: InputComputer[]): string | undefined {
  const { id, name, connector } = target;
  return assignments.find((item) => item.input === input && item.path.toLowerCase() === id.toLowerCase() && item.model === name && item.connector === connector)?.computer;
}
