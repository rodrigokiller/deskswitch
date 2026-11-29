import { join } from "node:path";
import { LocalListFile } from "./localListFile";
import { validInput } from "../shared/inputSwitch";
import type { DisplayTarget } from "../shared/monitor";

interface CachedPorts {
  path: string;
  name: string;
  connector: number;
  advertised: number[];
  at: number;
}

function valid(value: unknown): value is CachedPorts {
  if (!value || typeof value !== "object") return false;
  const item = value as CachedPorts;
  return (
    typeof item.path === "string" &&
    !!item.path &&
    typeof item.name === "string" &&
    Number.isInteger(item.connector) &&
    Number.isSafeInteger(item.at) &&
    item.at > 0 &&
    Array.isArray(item.advertised) &&
    item.advertised.length > 0 &&
    item.advertised.every(validInput) &&
    new Set(item.advertised).size === item.advertised.length
  );
}

const key = ({ path, name, connector }: Pick<CachedPorts, "path" | "name" | "connector">) => JSON.stringify([path, name, connector]);

export class MonitorPortCache {
  private readonly file: LocalListFile<CachedPorts>;
  constructor(folder: string) {
    this.file = new LocalListFile(join(folder, "monitor-ports.json"), valid, key, true);
  }

  async attach(targets: DisplayTarget[]): Promise<DisplayTarget[]> {
    const saved = new Map((await this.file.list().catch(() => [])).map((item) => [key(item), item]));
    return targets.map((target) => {
      const cached = target.pathKnown ? saved.get(key({ path: target.id, name: target.name, connector: target.connector })) : undefined;
      return cached ? { ...target, cachedPorts: { advertised: cached.advertised, at: cached.at } } : target;
    });
  }

  save(target: DisplayTarget, advertised: number[], at: number) {
    const entry = { path: target.id, name: target.name, connector: target.connector, advertised, at };
    if (!target.pathKnown || !valid(entry)) return Promise.resolve();
    return this.file.update((items) => {
      const existing = items.find((item) => key(item) === key(entry));
      if (existing && existing.at > entry.at) return items;
      return [...items.filter((item) => key(item) !== key(entry)), entry].sort((a, b) => b.at - a.at).slice(0, 128);
    });
  }
}
