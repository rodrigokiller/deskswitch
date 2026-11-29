import koffi from "koffi";
import { physicalIdentity } from "../../shared/edid";

const advapi = koffi.load("advapi32.dll");
// HKEY_LOCAL_MACHINE is (HKEY)(LONG)0x80000002: sign-extended on 64-bit, hence the negative intptr.
const localMachine = -2147483646;
const binaryOnly = 0x08;
const regGetValue = advapi.func("long __stdcall RegGetValueW(intptr_t, str16, str16, uint32_t, void *, void *, void *)");

// The EDID Windows cached for this exact connection, read from the registry: no DDC/CI traffic to the monitor.
export function physicalKey(devicePath: string): string | null {
  const parts = /^\\\\\?\\DISPLAY#([^#]+)#([^#]+)#\{[\da-f-]+\}$/i.exec(devicePath);
  if (!parts) return null;
  const data = Buffer.alloc(2048);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(data.length);
  const status = regGetValue(localMachine, `SYSTEM\\CurrentControlSet\\Enum\\DISPLAY\\${parts[1]}\\${parts[2]}\\Device Parameters`, "EDID", binaryOnly, null, data, size);
  return status === 0 ? physicalIdentity(new Uint8Array(data.subarray(0, size.readUInt32LE()))) : null;
}
