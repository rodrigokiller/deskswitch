import { inputLabel, isBuiltIn, samsungInputLabel, type DisplayTarget, type InventoryEntry } from "../shared/monitor";
import type { Assignment } from "../shared/profiles";
import type { Messages } from "../shared/locale";
import { ownLabel } from "../shared/monitorInputs";

export function connection(code: number, text: Messages) {
  return (
    (
      { 0: "VGA", 4: "DVI", 5: "HDMI", 6: "LVDS", 10: "DisplayPort", 11: "DisplayPort (eDP)", 16: "Indirect", 17: text.virtual, 18: "DisplayPort (USB4)", 2147483648: text.internal } as Record<
        number,
        string
      >
    )[code] ?? `${text.unknown} (0x${code.toString(16)})`
  );
}
// Compact input names for keys and screens on the map. Raw codes stay raw when the monitor contradicts its own list.
export function inputShort(code: number, raw = false) {
  const labels: Record<number, string> = { 1: "VGA 1", 2: "VGA 2", 3: "DVI 1", 4: "DVI 2", 15: "DP 1", 16: "DP 2", 17: "HDMI 1", 18: "HDMI 2" };
  return (!raw && labels[code]) || `0x${code.toString(16).toUpperCase().padStart(2, "0")}`;
}
// The Samsung bench exception: on the verified serial its own codes name DP, USB-C and HDMI even though its list advertises others.
export function verifiedPorts(entry: InventoryEntry | undefined) {
  return !!entry?.reading?.verifiedSamsungInputs;
}
// Port name of a code as this target reports it. Everywhere else a contradicted list keeps codes raw.
export function portName(entry: InventoryEntry | undefined, code: number, short = false) {
  const samsung = verifiedPorts(entry) ? samsungInputLabel(code) : undefined;
  if (samsung) return short ? samsung.replace("DisplayPort", "DP") : samsung;
  // An input the owner declared goes by the name they gave it. Where their inputs stand in place of the monitor's
  // list, any other code is only a code.
  const own = verifiedPorts(entry) ? undefined : entry?.target.own;
  const declared = ownLabel(own, code);
  if (declared) return declared;
  const raw = !entry || (own ? own.replace : !!entry.mappingIssue);
  return short ? inputShort(code, raw) : inputLabel(code, raw);
}
// A list with a known read time, saved or fresh, is the expected source of keys. Only a stale target or a list of unknown age is shown as not fresh.
export function staleList(entry: InventoryEntry) {
  return entry.stale || !entry.online || (!entry.reading?.advertised && entry.portsAt === undefined);
}
// Screens drawn on the map, in Windows desktop coordinates: online and with a real size.
export function desktopScreens(entries: InventoryEntry[]) {
  return entries.flatMap(({ target, online }) => (online && target.bounds && target.bounds.width > 0 && target.bounds.height > 0 ? [{ id: target.id, ...target.bounds }] : []));
}
// Without a matching target there is no reading to tell which port a code means.
/** The port a profile names on a monitor, as that monitor's own keys call it: the verified Samsung says DP, USB-C and HDMI. */
export function assignmentPort(assignment: Assignment & { input: number }, entries: InventoryEntry[], short = true) {
  return portName(
    entries.find((item) => item.target.pathKnown && item.target.id === assignment.path && item.target.name === assignment.name),
    assignment.input,
    short,
  );
}
export function assignmentRaw(assignment: Assignment, entries: InventoryEntry[]) {
  const entry = entries.find((item) => item.target.pathKnown && item.target.id === assignment.path && item.target.name === assignment.name);
  return !entry || !!entry.mappingIssue;
}
export function ordinal(index: number) {
  return String(index + 1).padStart(2, "0");
}
export function hertz(hz: number) {
  return `${Number(hz.toFixed(2))} Hz`;
}
export function mode(target: DisplayTarget, text: Messages) {
  const size = target.bounds ? `${target.bounds.width} × ${target.bounds.height}` : text.unmapped;
  return target.hz === null ? size : `${size} · ${hertz(target.hz)}`;
}
export function isPrimary(target: DisplayTarget) {
  return target.bounds?.x === 0 && target.bounds.y === 0;
}
/** What a screen with no name of its own is called: the notebook's screen, or an unnamed monitor. */
export function unnamed(target: Pick<DisplayTarget, "connector">, text: Messages) {
  return isBuiltIn(target) ? text.builtInName : text.name;
}
