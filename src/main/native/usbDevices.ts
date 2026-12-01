import koffi from "koffi";

// The USB devices plugged into this computer now, as the Windows configuration manager lists them. Read only: a list
// of device instances and the name each gives itself. Nothing is opened, asked of a device or changed.

const cfg = koffi.load("cfgmgr32.dll");
const listSize = cfg.func("uint32_t __stdcall CM_Get_Device_ID_List_SizeW(void *, str16, uint32_t)");
const listIds = cfg.func("uint32_t __stdcall CM_Get_Device_ID_ListW(str16, void *, uint32_t, uint32_t)");
const locate = cfg.func("uint32_t __stdcall CM_Locate_DevNodeW(void *, str16, uint32_t)");
const property = cfg.func("uint32_t __stdcall CM_Get_DevNode_PropertyW(uint32_t, void *, void *, void *, void *, uint32_t)");

const byEnumerator = 0x1;
const presentOnly = 0x100;
const stringType = 0x12;

/** A DEVPROPKEY: the property set's GUID and the property's number in it. */
function propertyKey(guid: string, id: number) {
  const hex = guid.replaceAll("-", "");
  const key = Buffer.alloc(20);
  key.writeUInt32LE(parseInt(hex.slice(0, 8), 16), 0);
  key.writeUInt16LE(parseInt(hex.slice(8, 12), 16), 4);
  key.writeUInt16LE(parseInt(hex.slice(12, 16), 16), 6);
  Buffer.from(hex.slice(16), "hex").copy(key, 8);
  key.writeUInt32LE(id, 16);
  return key;
}
// The name the device reports on the bus ("Keychron K8"), then the one Windows gives it ("USB Composite Device").
const names = [propertyKey("540b947e-8b40-45bc-a8a2-6a0b894cbda2", 4), propertyKey("a45c254e-df1c-4efd-8020-67d146a850e0", 14), propertyKey("a45c254e-df1c-4efd-8020-67d146a850e0", 2)];

function nameOf(instance: string): string {
  const node = Buffer.alloc(4);
  if (locate(node, instance, 0) !== 0) return "";
  for (const key of names) {
    const type = Buffer.alloc(4);
    const size = Buffer.alloc(4);
    const text = Buffer.alloc(512);
    size.writeUInt32LE(text.length);
    if (property(node.readUInt32LE(), key, type, text, size, 0) !== 0 || type.readUInt32LE() !== stringType) continue;
    const name = text.toString("utf16le", 0, Math.min(text.length, size.readUInt32LE())).split("\0")[0]!.trim();
    if (name) return name;
  }
  return "";
}

/** Every present device of the USB enumerator, by instance id, with its name. Empty when Windows refuses the list. */
export function presentUsb(): { id: string; name: string }[] {
  const flags = byEnumerator | presentOnly;
  // The list can grow between asking its size and reading it: asked again a couple of times.
  for (let attempt = 0; attempt < 3; attempt++) {
    const length = Buffer.alloc(4);
    if (listSize(length, "USB", flags) !== 0) return [];
    const count = length.readUInt32LE();
    if (count < 2 || count > 1_000_000) return [];
    const list = Buffer.alloc(count * 2);
    const result = listIds("USB", list, count, flags);
    if (result !== 0) continue;
    return list
      .toString("utf16le")
      .split("\0")
      .filter(Boolean)
      .map((id) => ({ id, name: nameOf(id) }));
  }
  return [];
}
