import { join } from "node:path";
import { isMonitorInputs, withInputs, type MonitorInputs, type OwnInputs } from "../shared/monitorInputs";
import type { DisplayTarget } from "../shared/monitor";
import { LocalListFile } from "./localListFile";

/** The inputs the owner declared for each monitor, in monitor-inputs.json. */
export class MonitorInputStore {
  private file: LocalListFile<MonitorInputs>;
  constructor(folder: string) {
    this.file = new LocalListFile(join(folder, "monitor-inputs.json"), isMonitorInputs, (item) => item.physical ?? JSON.stringify([item.path.toLowerCase(), item.name]));
  }
  list() {
    return this.file.list();
  }
  /** Sets one monitor's inputs, or removes its entry with null. */
  save(target: Pick<DisplayTarget, "id" | "name" | "physical">, own: OwnInputs | null) {
    return this.file.update((items) => withInputs(items, target, own));
  }
}
