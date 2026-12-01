import { validInput } from "./inputSwitch";
import { validAliasText } from "./monitorAlias";
import { verifiedSamsungPorts, type DisplayTarget, type InventoryEntry } from "./monitor";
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
  if (entry.reading?.verifiedSamsungInputs) return [...verifiedSamsungPorts];
  const fixed = entryInputs(entry);
  return fixed.issue ? [] : fixed.ports;
}

export function visibleComputer(entry: InventoryEntry, assignments: InputComputer[]): string | undefined {
  const input = entry.reading?.input;
  if (entry.stale || entry.pendingInput !== null || entry.reading?.issue || input == null || !availableComputerInputs(entry).includes(input)) return;
  return computerForInput(entry.target, input, assignments);
}

export function computerForInput(target: DisplayTarget, input: number, assignments: InputComputer[]): string | undefined {
  const { id, name, connector } = target;
  return assignments.find((item) => item.input === input && item.path.toLowerCase() === id.toLowerCase() && item.model === name && item.connector === connector)?.computer;
}
