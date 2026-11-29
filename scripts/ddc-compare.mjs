import { spawnSync } from "node:child_process";
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, rmdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

const [exe, serial, ...extra] = process.argv.slice(2);
if (!exe || basename(exe).toLowerCase() !== "controlmymonitor.exe" || !serial || !/^[a-z0-9][a-z0-9_-]*$/i.test(serial) || /^(primary|secondary)$/i.test(serial) || extra.length)
  throw new Error("Informe ControlMyMonitor.exe e o serial exato. Somente /GetValue é permitido.");
const directory = fileURLToPath(new URL("../validation/ddc/", import.meta.url));
mkdirSync(directory, { recursive: true });
const path = join(directory, `control-${new Date().toISOString().replaceAll(":", "-")}-${process.pid}.jsonl`);
const temp = mkdtempSync(join(tmpdir(), "deskswitch-cmm-"));
try {
  const copy = join(temp, "ControlMyMonitor.exe");
  copyFileSync(exe, copy);
  console.log(`Registro local: ${path}`);
  const origin = performance.now();
  for (const offset of [0, 500, 1000, 2000, 5000, 10000]) {
    await sleep(Math.max(0, origin + offset - performance.now()));
    const start = performance.now();
    const result = spawnSync(copy, ["/GetValue", serial, "60"], { cwd: temp, timeout: 5000, windowsHide: true });
    appendFileSync(
      path,
      JSON.stringify({
        utc: new Date().toISOString(),
        command: "/GetValue",
        serial,
        vcp: "60",
        scheduledMs: offset,
        actualStartMs: start - origin,
        processMs: performance.now() - start,
        exitValue: result.status,
        error: result.error?.message,
      }) + "\n",
    );
    if (result.error || result.status === null) throw result.error ?? new Error("Processo interrompido");
  }
} finally {
  for (const name of ["ControlMyMonitor.exe", "ControlMyMonitor.cfg"]) rmSync(join(temp, name), { force: true });
  rmdirSync(temp);
}
