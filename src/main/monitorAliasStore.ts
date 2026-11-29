import { join } from "node:path";
import { aliasKey, isMonitorAlias, validAliasText, type MonitorAlias } from "../shared/monitorAlias";
import { LocalListFile } from "./localListFile";

export class MonitorAliasStore {
  private file: LocalListFile<MonitorAlias>;
  constructor(folder: string) {
    this.file = new LocalListFile(join(folder, "monitor-aliases.json"), isMonitorAlias, (item) => aliasKey(item.path, item.name));
  }
  list() {
    return this.file.list();
  }
  async save(path: string, name: string, alias: unknown) {
    if (!validAliasText(alias)) throw new Error("Invalid monitor name");
    const value = alias.trim();
    const key = aliasKey(path, name);
    return this.file.update((items) => {
      const next = items.filter((item) => aliasKey(item.path, item.name) !== key);
      if (value && value !== name) next.push({ path, name, alias: value });
      return next;
    });
  }
}
