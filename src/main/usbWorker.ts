import type { NativeUsb } from "./usbSystem";

// The USB process: lists the devices plugged into this computer when asked, off the main process. It only reads.

export type UsbAsk = { id: number };
export type UsbAnswer = { id: number; instances: { id: string; name: string }[] | null };

let native: NativeUsb | null = null;
process.parentPort.on("message", async ({ data }: { data: UsbAsk }) => {
  let instances: UsbAnswer["instances"] = null;
  try {
    native ??= await import("./native/usbDevices");
    instances = native.presentUsb();
  } catch {}
  process.parentPort.postMessage({ id: data.id, instances } satisfies UsbAnswer);
});
