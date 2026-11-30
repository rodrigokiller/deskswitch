// Physical identity of a monitor from its EDID: manufacturer, serial and, when the serial is only a number, the product
// code. Device paths change from one computer to another (and with the cable); this key is how two paired computers
// agree they see the same screen.

/**
 * The key of the monitor itself, from a key in the `MFG+product:serial` form. Some monitors give each input an EDID of
 * its own: the bench Samsung answers product 7173 on DisplayPort and 7174 on USB-C, with the same serial. A serial
 * written as text, with letters and digits, names the unit, so the product code is left out (`SAM:HNMX200072`) and
 * every input of one monitor shares a key. A serial that is only a number keeps the product code. Keys from a paired
 * computer on an earlier version, which always carried the product code, come out the same.
 */
export function panelKey(physical: string) {
  const match = /^([A-Z]{3})[0-9A-F]{4}:(.+)$/.exec(physical);
  const serial = match?.[2] ?? "";
  return match && serial.length >= 6 && /[A-Za-z]/.test(serial) && /\d/.test(serial) ? `${match[1]}:${serial}` : physical;
}

/** The monitor's key (see panelKey), or null when the EDID gives no serial to tell units apart. */
export function physicalIdentity(edid: Uint8Array): string | null {
  if (edid.length < 128) return null;
  const header = [0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00];
  if (header.some((byte, index) => edid[index] !== byte)) return null;
  if (edid.subarray(0, 128).reduce((sum, byte) => sum + byte, 0) % 256 !== 0) return null;
  const vendor = (edid[8]! << 8) | edid[9]!;
  const manufacturer = [10, 5, 0].map((shift) => String.fromCharCode(64 + ((vendor >> shift) & 31))).join("");
  if (!/^[A-Z]{3}$/.test(manufacturer)) return null;
  const product = (edid[10]! | (edid[11]! << 8)).toString(16).toUpperCase().padStart(4, "0");
  let serial = "";
  for (let offset = 54; offset <= 108; offset += 18) {
    // A display descriptor starts with three zero bytes; tag 0xFF holds the serial as text.
    if (edid[offset] || edid[offset + 1] || edid[offset + 2] || edid[offset + 3] !== 0xff) continue;
    serial = String.fromCharCode(...edid.subarray(offset + 5, offset + 18))
      .split(/[\n\0]/)[0]!
      .trim();
  }
  const numeric = (edid[12]! | (edid[13]! << 8) | (edid[14]! << 16) | (edid[15]! << 24)) >>> 0;
  if (!serial && !numeric) return null;
  return panelKey(`${manufacturer}${product}:${serial || numeric}`);
}
