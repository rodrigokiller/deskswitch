import type { DisplayTarget } from "./monitor";

export interface MonitorAlias {
  path: string;
  name: string;
  alias: string;
}

export const maxAliasLength = 64;
export function validAliasText(value: unknown): value is string {
  return typeof value === "string" && value.length <= maxAliasLength && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value);
}
export function isMonitorAlias(value: unknown): value is MonitorAlias {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<MonitorAlias>;
  return (
    typeof item.path === "string" &&
    !!item.path.trim() &&
    item.path.length <= 512 &&
    typeof item.name === "string" &&
    !!item.name.trim() &&
    item.name.length <= 128 &&
    validAliasText(item.alias) &&
    !!item.alias &&
    item.alias === item.alias.trim()
  );
}
export function aliasKey(path: string, name: string) {
  return JSON.stringify([path.toLowerCase(), name]);
}
export function monitorNames(aliases: MonitorAlias[]) {
  const names = new Map(aliases.map((item) => [aliasKey(item.path, item.name), item.alias]));
  const saved = (path: string, name: string) => names.get(aliasKey(path, name));
  return {
    saved,
    forTarget: (target: Pick<DisplayTarget, "pathKnown" | "id" | "name">) => (target.pathKnown && saved(target.id, target.name)) || target.name,
    forAssignment: (item: Pick<MonitorAlias, "path" | "name">) => saved(item.path, item.name) || item.name,
  };
}
