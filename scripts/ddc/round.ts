import { execFileSync, spawnSync } from "node:child_process";
import { closeSync, copyFileSync, mkdtempSync, openSync, rmdirSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import koffi from "koffi";
import { advertisedInputs, sendInputOnce, withMonitor, type NativeObservation } from "../../src/main/native/probe";
import { topology } from "../../src/main/native/topology";
import { locate, options, pinIdentity, singleTrial } from "./protocol";
import { settledInput } from "./round-policy";
import { decodeEdid, listsVcp } from "./identification";

const serial = "1153600802756",
  name = "PL2730H";
const config = options(["--name", name, "--serial", serial]);
// The bench's own copy of NirSoft ControlMyMonitor, named by the environment: never shipped with the app.
const exe = process.env.CONTROLMYMONITOR_EXE ?? "ControlMyMonitor.exe";
const origin = performance.now();
let phase = "baseline",
  writes = 0,
  instance = "",
  path = "",
  spare = "",
  previousTopology = "";
const elapsed = () => Math.round((performance.now() - origin) * 10) / 10;
function log(event: string, fields: Record<string, unknown> = {}) {
  writeSync(1, JSON.stringify({ utc: new Date().toISOString(), ms: elapsed(), phase, event, ...fields }) + "\n");
}
function stop(reason: string): never {
  throw new Error(reason);
}
const ps = (script: string) =>
  execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "$ErrorActionPreference='Stop';" + script], { encoding: "utf8", timeout: 8000, windowsHide: true }).trim();
function identify() {
  const rows = JSON.parse(
    ps(`$rows=@(Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorID -OperationTimeoutSec 5 | ForEach-Object {
    $s=-join ($_.SerialNumberID|Where-Object {$_}|ForEach-Object {[char]$_}); if ($s -ceq '${serial}') {@{serial=$s;name=(-join ($_.UserFriendlyName|Where-Object {$_}|ForEach-Object {[char]$_}));instance=$_.InstanceName;active=$_.Active}}}); ConvertTo-Json -Compress -InputObject $rows`),
  );
  const key = pinIdentity(rows, config);
  if (instance && key !== instance) stop("WMI identity changed");
  instance = key;
  return checkPath();
}
function checkPath() {
  const all = topology();
  const target = locate(all, instance, name);
  const signature = JSON.stringify(all.map((item) => [item.id, item.source, item.connector]).sort());
  if (signature !== previousTopology) {
    log("topology", { active: all.map(({ id, source, name, connector, bounds }) => ({ id, source, name, connector, bounds })) });
    previousTopology = signature;
  }
  if (!target || (path && path !== target.id)) stop("target disappeared or became ambiguous");
  const backup = all.find((item) => item.pathKnown && item.id !== target.id && item.source !== target.source && item.name === "VG248" && item.bounds && (spare === "" || item.id === spare));
  if (!backup) stop("independent desktop display no longer enumerated");
  path = target.id;
  spare = backup.id;
  return target;
}
function quiet(until: number) {
  const signal = new Int32Array(new SharedArrayBuffer(4));
  while (performance.now() < until) {
    checkPath();
    Atomics.wait(signal, 0, 0, Math.min(250, Math.max(0, until - performance.now())));
  }
  checkPath();
}
function noClients() {
  const clients = ps(
    "@(Get-Process -Name 'ControlMyMonitor','Monitorian','Twinkle Tray','DeskSwitch','PowerToys.PowerDisplay','ClickMonitorDDC' -ErrorAction SilentlyContinue) | ForEach-Object {$_.ProcessName}",
  );
  if (clients) stop(`other local DDC client: ${clients}`);
}
const kernel = koffi.load("kernel32.dll"),
  getError = kernel.func("uint32_t __stdcall GetLastError()"),
  clearError = kernel.func("void __stdcall SetLastError(uint32_t)");
const get = koffi.load("dxva2.dll").func("int __stdcall GetVCPFeatureAndVCPFeatureReply(void *, uint8_t, void *, void *, void *)");
const observer: NativeObservation = {
  call(name, invoke) {
    const start = performance.now();
    clearError(0);
    const result = invoke();
    const error = result ? null : getError();
    log("native", { name, result, error, hex: error === null ? null : `0x${error.toString(16).toUpperCase()}`, durationMs: performance.now() - start });
    return result;
  },
  acquired(logical, physical) {
    log("handles", { logical: String(logical), physical: String(physical) });
  },
};
type Held = { handle: unknown; same: () => boolean };
function physical<Result>(work: (held: Held) => Result) {
  const target = checkPath();
  return withMonitor<Result>(
    target.id,
    name,
    (issue) => stop(`physical: ${issue}`),
    (handle, same) => work({ handle, same }),
    observer,
  );
}
function guarded(held?: Held) {
  identify();
  if (held && !held.same()) stop("physical mapping changed");
}
function read(held: Held, feature: 0x60 | 0x10 | 0xae | 0xc8 | 0xc9 | 0xdf, label: string, justVerified = false) {
  if (!justVerified) guarded(held);
  else {
    checkPath();
    if (!held.same()) stop("identity changed on retained handle");
  }
  const type = Buffer.alloc(4),
    value = Buffer.alloc(4),
    max = Buffer.alloc(4);
  const ok = observer.call("GetVCPFeatureAndVCPFeatureReply", () => get(held.handle, feature, type, value, max));
  const raw = ok ? value.readUInt32LE() : null;
  log("read", { label, feature, raw, lowByte: raw === null ? null : raw & 255, max: ok ? max.readUInt32LE() : null, type: ok ? type.readUInt32LE() : null });
  if (!held.same()) stop("mapping changed during read");
  return raw;
}
const fresh = (feature: 0x60 | 0x10, label: string) => physical((held) => read(held, feature, label));
function inventory() {
  phase = "identify-only";
  noClients();
  identify();
  log("identity", { name, serial, instance, path, spare });
  const key = `HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\${instance}\\Device Parameters`.replaceAll("'", "''");
  const raw = Buffer.from(ps(`[Convert]::ToBase64String((Get-ItemProperty -LiteralPath '${key}' -Name EDID).EDID)`), "base64");
  const edid = decodeEdid(raw);
  log("edid", { source: "Windows PnP cache, desktop DP", ...edid });
  if (!edid.valid || edid.name !== name || edid.serialText !== serial) stop("cached EDID incomplete or does not match target");
  physical((held) => {
    function guard() {
      noClients();
      guarded(held);
    }
    const dx = koffi.load("dxva2.dll");
    const lengthOf = dx.func("int __stdcall GetCapabilitiesStringLength(void *, void *)");
    const capsOf = dx.func("int __stdcall CapabilitiesRequestAndCapabilitiesReply(void *, void *, uint32_t)");
    const length = Buffer.alloc(4);
    guard();
    const size = observer.call("GetCapabilitiesStringLength", () => lengthOf(held.handle, length)) ? length.readUInt32LE() : 0;
    let text: string | null = null;
    if (size > 0 && size <= 65536) {
      const buffer = Buffer.alloc(size);
      guard();
      if (observer.call("CapabilitiesRequestAndCapabilitiesReply", () => capsOf(held.handle, buffer, size))) text = buffer.toString("latin1").replace(/\0+$/, "");
    }
    log("full-capabilities", { size, text });
    for (const [feature, label] of [
      [0x60, "input"],
      [0xc9, "firmware-level"],
      [0xdf, "mccs-version"],
      [0xc8, "controller-type"],
    ] as const) {
      const advertised = listsVcp(text, feature);
      if (feature === 0xc8 && !advertised) {
        log("skipped", { label, feature, advertised });
        continue;
      }
      guard();
      read(held, feature, label, true);
    }
  });
  log("end", { writes, saveCalls: 0 });
}
function cmm(dir: string, byte: 0 | 1, to?: number) {
  const command = to === undefined ? "/GetValue" : "/SetValue";
  if (to !== undefined && to !== 15 && to !== 17) stop("invalid input");
  writeFileSync(join(dir, "ControlMyMonitor.cfg"), `[General]\r\nUseOnlyOneByte=${byte}\r\nTryAgainOnFailure=0\r\nTrayIcon=0\r\n`, "ascii");
  guarded();
  if (to !== undefined) intent("ControlMyMonitor", to);
  const start = performance.now();
  const result = spawnSync(join(dir, "ControlMyMonitor.exe"), [command, serial, "60", ...(to === undefined ? [] : [String(to)])], { cwd: dir, timeout: 8000, windowsHide: true });
  log("cmm", { command, byte, to, status: result.status, durationMs: performance.now() - start, error: result.error?.message });
  if (result.error || result.status === null) stop("utility timeout or unknown delivery");
  checkPath();
  return result.status;
}
function intent(method: string, to: number) {
  if (process.argv[2] !== "--execute-round" || writes >= 5 || ![15, 17].includes(to)) stop("round authorization, budget or destination");
  log("write-intent", { ordinal: ++writes, method, serial, feature: 0x60, to });
}
function controlHdmiToDp() {
  phase = "A-no-save";
  noClients();
  const target = identify();
  if (target.connector !== 10 || !target.bounds) stop("expected an active external DisplayPort target");
  log("identity", { name, serial, instance, path, spare, desktopHz: target.hz });
  const trial = singleTrial({ from: 17, to: 15 });
  physical((held) => {
    if (read(held, 0x60, "initial") !== 17) stop("not starting from HDMI; no Set or Save");
    guarded(held);
    const ports = advertisedInputs(held.handle, observer);
    log("advertised", { ports });
    if (!ports?.includes(17) || !ports.includes(15)) stop("both ports must be advertised");
    read(held, 0xae, "signal-before");
    noClients();
    const before = read(held, 0x60, "preflight");
    const result = trial(before, ports, held.same, (to) => {
      if (writes !== 0 || to !== 15 || checkPath().connector !== 10) stop("control write guard");
      log("write-intent", { ordinal: ++writes, method: "native", serial, feature: 0x60, to });
      return sendInputOnce(held.handle, to, observer);
    });
    const returnedAt = performance.now();
    if (result !== "api-true") stop(result);
    const samples = [];
    for (const delay of [5000, 10000]) {
      quiet(returnedAt + delay);
      const input = read(held, 0x60, `after-${delay}`);
      samples.push({ input, sinceReturnMs: performance.now() - returnedAt });
      if (input !== 15 && input !== 17) stop("unknown input after Set; no further commands");
    }
    const verticalRaw = read(held, 0xae, "signal-after");
    log("end", { writes, saveCalls: 0, samples, verticalRaw, visual: "not observed by software" });
  });
}
type Method = "native" | "cmm";
function run(dir: string, matched: boolean) {
  noClients();
  identify();
  log("identity", { name, serial, instance, path, spare });
  const initial = fresh(0x60, "initial");
  if (initial !== 15 && initial !== 17) stop("unknown starting input");
  fresh(0x10, "brightness-read-only-baseline");
  const toggles = [cmm(dir, 0), cmm(dir, 1)];
  if (toggles.some((value) => value !== initial)) stop("native/utility discrepancy before write");
  const ports = physical((held) => {
    guarded(held);
    const value = advertisedInputs(held.handle, observer);
    if (!held.same()) stop("changed while reading capabilities");
    return value;
  });
  log("advertised", { ports });
  if (!ports?.includes(15) || !ports.includes(17)) stop("both ports not advertised for this identity");
  const plan: [Method, number, (0 | 1)?][] = matched
    ? [
        ["native", 0],
        ["native", 10],
        ["cmm", 5, 0],
        ["cmm", 10, 1],
      ]
    : [
        ["native", 2],
        ["cmm", 5],
        ["native", 5],
        ["native", 10],
        ["cmm", 10],
      ];
  let state = initial;
  let comparedHDMI = false;
  for (const [method, seconds, byte = 1] of plan) {
    phase = `${writes + 1}-${method}-${seconds}s`;
    quiet(performance.now() + 2200);
    noClients();
    const to = state === 15 ? 17 : 15;
    if (fresh(0x60, "preflight") !== state) stop("input changed between trials");
    let returnedAt = 0;
    let first: number | null;
    if (method === "native") {
      first = physical((held) => {
        guarded(held);
        intent(method, to);
        sendInputOnce(held.handle, to, observer);
        returnedAt = performance.now();
        quiet(returnedAt + seconds * 1000);
        return read(held, 0x60, "retained", seconds === 0);
      });
    } else {
      cmm(dir, byte, to);
      returnedAt = performance.now();
      quiet(returnedAt + seconds * 1000);
      first = fresh(0x60, "first-fresh");
    }
    const second = fresh(0x60, "reacquired");
    if (second === null && first === null) stop("DDC lost on two observations, no further writes");
    fresh(0x10, "brightness-read-only-after");
    quiet(Math.max(returnedAt + 10000, performance.now() + 500));
    const final = fresh(0x60, "final");
    log("trial-end", { from: state, to, seconds, method, first, second, final, sinceReturnMs: performance.now() - returnedAt });
    if (!settledInput(first, second, final, to)) stop("unstable or unavailable input; no blind write");
    if (matched && final === 17 && !comparedHDMI) {
      if (cmm(dir, 0) !== 17 || cmm(dir, 1) !== 17) stop("HDMI raw/utility discrepancy");
      comparedHDMI = true;
    }
    if (!matched && state !== initial && final === initial) {
      state = final;
      log("round-trip-readback");
      break;
    }
    state = final;
  }
  phase = "final";
  cmm(dir, 0);
  cmm(dir, 1);
  log("end", { writes, initial, final: state, visual: "not observed" });
}

function main() {
  const matched = process.argv.slice(2).join(" ") === `--execute-round ${serial} --matched`;
  const passive = process.argv.slice(2).join(" ") === `--observe-round ${serial}`;
  const inventoryOnly = process.argv.slice(2).join(" ") === `--identify-only ${serial}`;
  const control = process.argv.slice(2).join(" ") === `--control-hdmi-to-dp ${serial}`;
  const followup = process.argv.slice(2).join(" ") === `--observe-input ${serial}`;
  if (!followup && !control && !inventoryOnly && !passive && !matched && process.argv.slice(2).join(" ") !== `--execute-round ${serial}`) stop("no matching round authorization");
  const lock = join("validation", "ddc", "round-active.lock");
  const fd = openSync(lock, "wx");
  let dir: string | undefined;
  try {
    if (followup) {
      phase = "passive-input";
      noClients();
      identify();
      log("identity", { name, serial, instance, path, spare });
      const input = fresh(0x60, "single-followup");
      log("end", { writes, saveCalls: 0, input });
      return;
    }
    if (control) return controlHdmiToDp();
    if (inventoryOnly) return inventory();
    dir = mkdtempSync(join(tmpdir(), "deskswitch-round-"));
    copyFileSync(exe, join(dir, "ControlMyMonitor.exe"));
    if (passive) {
      phase = "passive";
      noClients();
      identify();
      const before = fresh(0x60, "before-byte-comparison");
      const full = cmm(dir, 0),
        low = cmm(dir, 1);
      const after = fresh(0x60, "after-byte-comparison");
      const brightness = fresh(0x10, "brightness-read-only");
      log("end", { before, full, low, after, brightness, writes });
    } else run(dir, matched);
  } finally {
    if (dir) {
      for (const file of ["ControlMyMonitor.exe", "ControlMyMonitor.cfg"]) rmSync(join(dir, file), { force: true });
      rmdirSync(dir);
    }
    closeSync(fd);
    rmSync(lock);
  }
}
try {
  main();
} catch (error) {
  log("stop", { reason: String(error), writes });
  process.exitCode = 1;
}
