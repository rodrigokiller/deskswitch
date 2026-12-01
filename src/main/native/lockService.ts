import koffi from "koffi";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { connect } from "node:net";
import { join } from "node:path";
import { lockPipe, lockProtocol, lockRecord, type LockEvent, type LockServiceState } from "../../shared/lockService";
import type { LockLink, LockSystem } from "../lockService";

// The app's side of the lock screen service, as an ordinary user: it reads whether the service is there, asks an
// administrator to install or remove it (the Windows prompt decides), leaves the flag the service removes itself by,
// and talks to the service's helper over its pipe. Every handle opened here is closed on every path.
const advapi = koffi.load("advapi32.dll");
const kernel = koffi.load("kernel32.dll");
const shell = koffi.load("shell32.dll");
const OpenSCManagerW = advapi.func("intptr_t __stdcall OpenSCManagerW(str16 machine, str16 database, uint32_t access)");
const OpenServiceW = advapi.func("intptr_t __stdcall OpenServiceW(intptr_t manager, str16 name, uint32_t access)");
const QueryServiceStatus = advapi.func("int __stdcall QueryServiceStatus(intptr_t service, void *status)");
const CloseServiceHandle = advapi.func("int __stdcall CloseServiceHandle(intptr_t handle)");
const RegGetValueW = advapi.func("long __stdcall RegGetValueW(intptr_t key, str16 subkey, str16 value, uint32_t flags, void *type, void *data, void *size)");
const RegSetKeyValueW = advapi.func("long __stdcall RegSetKeyValueW(intptr_t key, str16 subkey, str16 value, uint32_t type, void *data, uint32_t size)");
const RegDeleteKeyValueW = advapi.func("long __stdcall RegDeleteKeyValueW(intptr_t key, str16 subkey, str16 value)");
const ProcessIdToSessionId = kernel.func("int __stdcall ProcessIdToSessionId(uint32_t pid, _Out_ uint32_t *session)");
const ShellExecuteW = shell.func("intptr_t __stdcall ShellExecuteW(void *window, str16 verb, str16 file, str16 parameters, str16 directory, int show)");

const serviceName = "DeskSwitchLockService";
const machineKey = "SOFTWARE\\DeskSwitch\\LockService";
const userKey = "Software\\DeskSwitch\\LockService";
// HKEY_LOCAL_MACHINE and HKEY_CURRENT_USER, sign-extended as Windows defines them.
const HKLM = -2147483646,
  HKCU = -2147483647;

function serviceState(): LockServiceState {
  const manager = OpenSCManagerW(null, null, 0x1);
  if (!manager) return "absent";
  try {
    const service = OpenServiceW(manager, serviceName, 0x4);
    if (!service) return "absent";
    try {
      const status = Buffer.alloc(28);
      return QueryServiceStatus(service, status) && status.readUInt32LE(4) === 4 ? "running" : "stopped";
    } finally {
      CloseServiceHandle(service);
    }
  } finally {
    CloseServiceHandle(manager);
  }
}

function installedVersion(): string | null {
  const data = Buffer.alloc(128);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(data.length, 0);
  if (RegGetValueW(HKLM, machineKey, "Version", 0x2, null, data, size) !== 0) return null;
  const text = data.toString("utf16le", 0, Math.max(0, size.readUInt32LE(0) - 2)).split("\0")[0]!;
  return /^\d+\.\d+\.\d+$/.test(text) ? text : null;
}

/** The SID of the account this app runs as: the one user the service will serve. */
function userSid(): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(join(process.env.SystemRoot ?? "C:\\Windows", "System32", "whoami.exe"), ["/user", "/fo", "csv", "/nh"], { windowsHide: true, timeout: 10_000 }, (error, stdout) => {
      resolve(error ? null : (/"(S-1-(?:5-21|12-1)-[\d-]+)"/.exec(stdout)?.[1] ?? null));
    });
  });
}

/** Runs the service's own program with an administrator's consent. The Windows prompt is the only way through. */
function elevated(exe: string, parameters: string): Promise<"ok" | "declined" | "failed"> {
  return new Promise((resolve) => {
    // Off the main thread: the call only returns when the prompt was answered.
    ShellExecuteW.async(null, "runas", exe, parameters, null, 0, (error: unknown, result: number | bigint) => {
      // Above 32 it started; 5 is the prompt refused.
      resolve(error ? "failed" : Number(result) > 32 ? "ok" : Number(result) === 5 ? "declined" : "failed");
    });
  });
}

function pipeLink(session: number): Promise<LockLink | null> {
  return new Promise((resolve) => {
    const socket = connect(lockPipe(session));
    let settled = false;
    const settle = (link: LockLink | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!link) socket.destroy();
      resolve(link);
    };
    const timer = setTimeout(() => settle(null), 2_000);
    socket.on("error", () => settle(null));
    socket.once("data", (hello: Buffer) => {
      if (hello.length < 4 || hello[0] !== 0x44 || hello[1] !== 0x53 || hello[2] !== lockProtocol) return settle(null);
      let closed: (() => void) | null = null;
      socket.once("close", () => closed?.());
      settle({
        send: (event: LockEvent) => !socket.destroyed && (socket.write(lockRecord(event)), true),
        close: () => socket.destroy(),
        onClose: (callback) => {
          closed = callback;
        },
      });
    });
  });
}

/** `exe` is the service's program as this app carries it; `app` is this app's own program, which the service will
 * accept on its pipe. Only the installed app can install the service: a development run has neither. */
export function lockSystem(exe: string, app: string, packaged: boolean): LockSystem {
  const session = [0];
  const sessionKnown = !!ProcessIdToSessionId(process.pid, session);
  return {
    available: packaged && existsSync(exe),
    status: () => {
      const state = serviceState();
      return { state, version: state === "absent" ? null : installedVersion() };
    },
    async install() {
      const sid = await userSid();
      if (!sid) return "failed";
      // A removal asked earlier must not take the new service away as soon as it starts.
      RegDeleteKeyValueW(HKCU, userKey, "Remove");
      return elevated(exe, `--install --sid ${sid} --app "${app}"`);
    },
    askRemoval() {
      const one = Buffer.alloc(4);
      one.writeUInt32LE(1, 0);
      RegSetKeyValueW(HKCU, userKey, "Remove", 4, one, 4);
    },
    uninstall: () => elevated(exe, "--uninstall"),
    connect: () => (sessionKnown ? pipeLink(session[0]!) : Promise.resolve(null)),
  };
}
