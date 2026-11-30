import { isBuiltIn, type DisplayTarget } from "./monitor";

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
// Brands by the EDID manufacturer code, for screens nobody has named. Panel makers inside notebooks are left out.
const brands: Partial<Record<string, string>> = {
  ACI: "ASUS",
  ACR: "Acer",
  AOC: "AOC",
  AUS: "ASUS",
  BNQ: "BenQ",
  DEL: "Dell",
  GBT: "Gigabyte",
  GSM: "LG",
  HPN: "HP",
  HWP: "HP",
  IVM: "Iiyama",
  LEN: "Lenovo",
  MSI: "MSI",
  PHL: "Philips",
  SAM: "Samsung",
  VSC: "ViewSonic",
};
export function brandedName(name: string, physical?: string) {
  const brand = physical ? brands[physical.slice(0, 3)] : undefined;
  return brand && name && !name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${name}` : name;
}

/** Local names first; then the name a paired computer gave the same physical screen; then brand and model. */
export function monitorNames(aliases: MonitorAlias[], shared: ReadonlyMap<string, string> = new Map()) {
  const names = new Map(aliases.map((item) => [aliasKey(item.path, item.name), item.alias]));
  const saved = (path: string, name: string) => names.get(aliasKey(path, name));
  return {
    saved,
    // A built-in screen's EDID name is a panel part number; without a local name it is called the notebook's screen.
    forTarget: (target: Pick<DisplayTarget, "pathKnown" | "id" | "name" | "physical"> & { connector?: number }) =>
      (target.pathKnown && saved(target.id, target.name)) ||
      (target.physical && shared.get(target.physical)) ||
      (target.connector !== undefined && isBuiltIn({ connector: target.connector }) ? "" : brandedName(target.name, target.physical)),
    forAssignment: (item: Pick<MonitorAlias, "path" | "name">) => saved(item.path, item.name) || item.name,
  };
}
