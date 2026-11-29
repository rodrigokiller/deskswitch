import { join } from "node:path";
import { isInputComputer, type InputComputer } from "../shared/inputComputer";
import { validInput } from "../shared/inputSwitch";
import { validAliasText } from "../shared/monitorAlias";
import type { DisplayTarget } from "../shared/monitor";
import { LocalListFile } from "./localListFile";

const monitorKey = ({ path, model, connector }: InputComputer) => JSON.stringify([path.toLowerCase(), model, connector]);

export class InputComputerStore {
  private readonly file: LocalListFile<InputComputer>;
  constructor(folder: string) {
    this.file = new LocalListFile(join(folder, "input-computers.json"), isInputComputer, (item) => JSON.stringify([monitorKey(item), item.input]));
  }

  list() {
    return this.file.list();
  }

  async save(target: DisplayTarget, input: unknown, computer: unknown) {
    if (!validInput(input) || !validAliasText(computer)) throw new Error("Invalid input computer");
    const entry = { path: target.id, model: target.name, connector: target.connector, input, computer: computer.trim() };
    return this.file.update((current) => [...current.filter((item) => monitorKey(item) !== monitorKey(entry) || item.input !== input), ...(entry.computer ? [entry] : [])]);
  }
}
