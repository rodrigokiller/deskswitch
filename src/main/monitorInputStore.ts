import { join } from "node:path";
import { isMonitorInputs, withInputs, type MonitorInputs, type OwnInputs } from "../shared/monitorInputs";
import type { DisplayTarget } from "../shared/monitor";
import { LocalListFile } from "./localListFile";

const isKey = (value: unknown): value is string => typeof value === "string" && !!value && value.length <= 96;

/** The inputs the owner declared for each monitor, in monitor-inputs.json. Beside it, proven-inputs.json lists the
 * monitors that were given their proven inputs here, so that removing them afterwards stays removed. */
export class MonitorInputStore {
  private file: LocalListFile<MonitorInputs>;
  private given: LocalListFile<string>;
  constructor(folder: string) {
    this.file = new LocalListFile(join(folder, "monitor-inputs.json"), isMonitorInputs, (item) => item.physical ?? JSON.stringify([item.path.toLowerCase(), item.name]));
    this.given = new LocalListFile(join(folder, "proven-inputs.json"), isKey, (item) => item);
  }
  /** Physical keys of the monitors that received their proven inputs on this computer. */
  provenGiven() {
    return this.given.list();
  }
  markProvenGiven(physical: string) {
    return this.given.update((items) => (items.includes(physical) ? items : [...items, physical]));
  }
  list() {
    return this.file.list();
  }
  /** Sets one monitor's inputs, or removes its entry with null. */
  save(target: Pick<DisplayTarget, "id" | "name" | "physical">, own: OwnInputs | null) {
    return this.file.update((items) => withInputs(items, target, own));
  }
}
