import { parseArgs } from "node:util";
import type { DisplayTarget } from "../../src/shared/monitor";

// The Samsung on the bench advertises inputs it does not have (1 and 3): its real codes come from its firmware. Only
// that serial may send a code outside the advertised list, one write per run, with the owner watching the screen.
export const benchSamsungSerial = "HNMX200072";

export function options(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      name: { type: "string" },
      serial: { type: "string" },
      once: { type: "boolean" },
      from: { type: "string" },
      to: { type: "string" },
      "vcp-only": { type: "boolean" },
      unadvertised: { type: "boolean" },
    },
  });
  if (!values.serial?.trim() || !values.name?.trim()) throw new Error("Informe --name e --serial exatos.");
  const valid = (value: string | undefined) => value !== undefined && /^[1-9]\d{0,2}$/.test(value) && Number(value) <= 255;
  if (values.once ? !valid(values.from) || !valid(values.to) || values.from === values.to : values.from !== undefined || values.to !== undefined)
    throw new Error("Uma troca exige --once, --from e --to distintos em decimal.");
  if (values.once && values["vcp-only"]) throw new Error("--vcp-only não permite escrita.");
  if (values.unadvertised && (!values.once || values.serial !== benchSamsungSerial)) throw new Error(`--unadvertised vale só para uma troca no Samsung da bancada (${benchSamsungSerial}).`);
  return {
    name: values.name,
    serial: values.serial,
    vcpOnly: !!values["vcp-only"],
    unadvertised: !!values.unadvertised,
    trial: values.once ? { from: Number(values.from), to: Number(values.to) } : null,
  };
}

type Identity = { name: string; serial: string; instance: string; active: boolean };
export function pinIdentity(rows: Identity[], expected: ReturnType<typeof options>) {
  const matches = rows.filter((row) => row.serial === expected.serial);
  const row = matches[0];
  if (matches.length !== 1 || !row || row.name !== expected.name || !row.active || !/^DISPLAY\\[^\\]+\\[^\\]+_\d+$/i.test(row.instance))
    throw new Error("Identidade WMI ausente, inativa ou ambígua; nenhum acesso DDC.");
  return row.instance.replace(/_\d+$/, "").toUpperCase();
}

export function locate(targets: DisplayTarget[], instance: string, name: string) {
  const matches = targets.filter((target) => {
    const parts = /^\\\\\?\\(DISPLAY#[^#]+#[^#]+)#\{[\da-f-]+\}$/i.exec(target.id);
    return parts?.[1]?.replaceAll("#", "\\").toUpperCase() === instance;
  });
  const target = matches[0];
  if (!target || matches.length !== 1 || !target.pathKnown || target.name !== name || !target.source || targets.filter((other) => other.source === target.source).length !== 1) return null;
  return target;
}

export function singleTrial(trial: { from: number; to: number } | null, unadvertised = false) {
  let attempted = false;
  return (input: number | null, advertised: number[] | null, same: () => boolean, write: (value: number) => boolean) => {
    if (!trial) return "read-only";
    if (attempted) return "already-attempted";
    if (input !== trial.from || (!unadvertised && !advertised?.includes(trial.to)) || !same()) return "precondition-failed";
    attempted = true;
    return write(trial.to) ? "api-true" : "api-false";
  };
}
