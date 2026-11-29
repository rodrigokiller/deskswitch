import koffi from "koffi";
import type { PowerFacts } from "../../shared/awake";

// Two quick reads for Keep awake, a few milliseconds each: the running program names (Toolhelp snapshot) and the
// power source. The snapshot handle is released on every path.
const kernel = koffi.load("kernel32.dll");
const createSnapshot = kernel.func("intptr_t __stdcall CreateToolhelp32Snapshot(uint32_t, uint32_t)");
const firstProcess = kernel.func("int __stdcall Process32FirstW(intptr_t, void *)");
const nextProcess = kernel.func("int __stdcall Process32NextW(intptr_t, void *)");
const closeHandle = kernel.func("int __stdcall CloseHandle(intptr_t)");
const powerStatus = kernel.func("int __stdcall GetSystemPowerStatus(void *)");

const snapProcesses = 2;
// PROCESSENTRY32W on x64: the executable name (260 UTF-16 units) starts at byte 44; the struct is 568 bytes.
const entryBytes = 568;
const nameOffset = 44;

export function runningPrograms(): string[] {
  const snapshot = createSnapshot(snapProcesses, 0);
  if (snapshot === -1 || snapshot === 0) return [];
  try {
    const names = new Set<string>();
    const entry = Buffer.alloc(entryBytes);
    entry.writeUInt32LE(entryBytes, 0);
    for (let more = firstProcess(snapshot, entry); more; more = nextProcess(snapshot, entry)) {
      const name = entry
        .toString("utf16le", nameOffset, nameOffset + 520)
        .split("\0")[0]!
        .toLowerCase();
      if (name.endsWith(".exe")) names.add(name);
    }
    return [...names].sort();
  } finally {
    closeHandle(snapshot);
  }
}

export function powerFacts(): PowerFacts {
  const status = Buffer.alloc(12);
  if (!powerStatus(status)) return { battery: false, ac: true, percent: null };
  const line = status.readUInt8(0),
    flag = status.readUInt8(1),
    percent = status.readUInt8(2);
  // Flag 128: no system battery; 255: unknown.
  return { battery: flag !== 255 && (flag & 128) === 0, ac: line !== 0, percent: percent === 255 ? null : percent };
}
