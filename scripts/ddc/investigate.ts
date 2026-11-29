import { execFileSync } from "node:child_process";
import { writeSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import koffi from "koffi";
import { topology } from "../../src/main/native/topology";
import { advertisedInputs, readInput, sendInputOnce, withMonitor, type NativeObservation } from "../../src/main/native/probe";
import { locate, options, pinIdentity, singleTrial } from "./protocol";

const origin = performance.now();
const elapsed = () => Math.round((performance.now() - origin) * 100) / 100;
let phase = "identity";
function log(event: string, fields: Record<string, unknown> = {}) {
  writeSync(1, JSON.stringify({ utc: new Date().toISOString(), ms: elapsed(), phase, event, ...fields }) + "\n");
}
const hex = (value: number | bigint) => `0x${value.toString(16).toUpperCase()}`;
const kernel = koffi.load("kernel32.dll");
const getError = kernel.func("uint32_t __stdcall GetLastError()");
const clearError = kernel.func("void __stdcall SetLastError(uint32_t)");
const observer: NativeObservation = {
  call(name, invoke) {
    const start = elapsed();
    clearError(0);
    const result = invoke();
    const error: number | null = result ? null : getError();
    log("native", { name, start, durationMs: elapsed() - start, result, lastError: error, errorHex: error === null ? null : hex(error) });
    return result;
  },
  acquired(logical, physical, description) {
    log("handles", { hmonitor: hex(logical), physical: hex(BigInt(String(physical))), description });
  },
};

function identity(config: ReturnType<typeof options>) {
  const wmi = `$ErrorActionPreference='Stop'; $rows=@(Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorID -OperationTimeoutSec 5 | ForEach-Object {
    $serial=(-join ($_.SerialNumberID | Where-Object {$_} | ForEach-Object {[char]$_})); if($serial -ceq $env:DESKSWITCH_DDC_SERIAL){
      @{serial=$serial;name=(-join ($_.UserFriendlyName | Where-Object {$_} | ForEach-Object {[char]$_}));instance=$_.InstanceName;active=$_.Active}
    }}); ConvertTo-Json -InputObject $rows -Compress`;
  const rows = JSON.parse(
    execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", wmi], {
      encoding: "utf8",
      timeout: 9000,
      windowsHide: true,
      env: { ...process.env, DESKSWITCH_DDC_SERIAL: config.serial },
    }),
  );
  log("WmiMonitorID", { matches: rows });
  return pinIdentity(rows, config);
}

async function investigate() {
  const config = options(process.argv.slice(2));
  log("start", { ...config, pid: process.pid, platform: process.arch, node: process.version, koffi: koffi.version, feature: "0x60" });
  const instance = identity(config);
  const attempt = singleTrial(config.trial, config.unadvertised);
  let anchor = 0;
  let attempted = false;
  let consecutive = 0;
  let previous: number | null = null;
  let previousSource: string | null = null;
  let previousTime: number | null = null;
  let stable: { value: number; firstMs: number | null; corroboratedMs: number } | null = null;

  function sample(initial: boolean) {
    const start = elapsed();
    const all = topology();
    const target = locate(all, instance, config.name);
    log("QueryDisplayConfig", {
      flags: "QDC_ONLY_ACTIVE_PATHS",
      durationMs: elapsed() - start,
      activePaths: all.length,
      target: target ? { path: target.id, source: target.source, connector: target.connector } : null,
      sameNamePaths: all.filter((item) => item.name === config.name).length,
    });
    if (!target) {
      log("no-unique-active-path");
      return null;
    }
    return withMonitor<{ value: number; source: string } | null>(
      target.id,
      config.name,
      (issue) => {
        log("unavailable", { issue });
        return null;
      },
      (handle, same) => {
        if (!same()) {
          log("path-changed");
          return null;
        }
        const input = readInput(handle, observer);
        log("read", { input, rawHex: input === null ? null : hex(input), lowByte: input === null ? null : input & 255 });
        if (!same()) {
          log("path-changed-after-read");
          return null;
        }
        if (initial) {
          const advertised = config.vcpOnly ? null : advertisedInputs(handle, observer);
          log("capabilities", { advertised, skipped: config.vcpOnly });
          const result = attempt(
            input,
            advertised,
            () => identity(config) === instance && same(),
            (to) => {
              attempted = true;
              log("single-write-intent", { to });
              try {
                return sendInputOnce(handle, to, observer);
              } finally {
                anchor = elapsed();
              }
            },
          );
          log("trial", { result });
          if (attempted) {
            if (same()) {
              const value = readInput(handle, observer);
              log("same-handle-after-set", { value, pathStillMatches: same() });
            } else log("same-handle-skipped", { reason: "path-changed" });
          }
        }
        return input === null ? null : { value: input, source: target.source };
      },
      observer,
    );
  }

  function observe(initial: boolean) {
    try {
      return sample(initial);
    } catch (error) {
      log("sample-error", { reason: String(error) });
      return null;
    }
  }
  phase = "before";
  observe(true);
  if (config.trial && !attempted) throw new Error("Pré-condição não satisfeita. Nenhuma escrita.");
  if (!attempted) anchor = elapsed();
  for (const offset of [0, 500, 1000, 2000, 5000, 10000]) {
    await sleep(Math.max(0, anchor + offset - elapsed()));
    phase = `fresh-${offset}`;
    log("sample-start", { scheduledMs: offset, actualMs: elapsed() - anchor });
    const reading = observe(false);
    const time = elapsed() - anchor;
    if (reading && reading.value === previous && reading.source === previousSource) consecutive++;
    else consecutive = reading ? 1 : 0;
    if (consecutive === 2 && !stable && reading && (!config.trial || reading.value === config.trial.to)) stable = { value: reading.value, firstMs: previousTime, corroboratedMs: time };
    previous = reading?.value ?? null;
    previousSource = reading?.source ?? null;
    previousTime = time;
    log("sample-end", { reading, actualMs: time, consecutive });
  }
  log("end", { attempted, firstCorroboratedPair: stable, finalConsecutive: consecutive, finalValue: previous, visual: "not observed" });
}

investigate().catch((error: unknown) => {
  log("abort", { reason: String(error) });
  process.exitCode = 1;
});
