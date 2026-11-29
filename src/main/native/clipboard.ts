import koffi from "koffi";
import { clipLimits, type ClipFormat, type ClipItem } from "../../shared/clipboard";
import { trimFormat, withTerminator } from "../clipboardPack";

// The Windows clipboard for the clipboard process, as raw formats: nothing is decoded or re-encoded, so a picture costs
// a copy of its memory and the other computer gets the same bytes. Writing needs a window to own the clipboard; this
// one is message-only and is pumped by the process. Every handle from GlobalAlloc goes to Windows or is freed here.

const user32 = koffi.load("user32.dll");
const kernel32 = koffi.load("kernel32.dll");
const MSG = koffi.struct("DSC_MSG", { hwnd: "void *", message: "uint32", wParam: "uintptr", lParam: "intptr", time: "uint32", x: "long", y: "long", priv: "uint32" });

const GetClipboardSequenceNumber = user32.func("uint32 __stdcall GetClipboardSequenceNumber()");
const OpenClipboard = user32.func("bool __stdcall OpenClipboard(void *hwnd)");
const CloseClipboard = user32.func("bool __stdcall CloseClipboard()");
const EmptyClipboard = user32.func("bool __stdcall EmptyClipboard()");
const IsClipboardFormatAvailable = user32.func("bool __stdcall IsClipboardFormatAvailable(uint32 format)");
const GetClipboardData = user32.func("void * __stdcall GetClipboardData(uint32 format)");
const SetClipboardData = user32.func("void * __stdcall SetClipboardData(uint32 format, void *memory)");
const RegisterClipboardFormatW = user32.func("uint32 __stdcall RegisterClipboardFormatW(const char16_t *name)");
const CreateWindowExW = user32.func(
  "void * __stdcall CreateWindowExW(uint32 exStyle, const char16_t *className, const char16_t *title, uint32 style, int x, int y, int width, int height, intptr parent, void *menu, void *instance, void *param)",
);
const DestroyWindow = user32.func("bool __stdcall DestroyWindow(void *hwnd)");
const PeekMessageW = user32.func("bool __stdcall PeekMessageW(_Out_ DSC_MSG *msg, void *hwnd, uint32 low, uint32 high, uint32 remove)");
const TranslateMessage = user32.func("bool __stdcall TranslateMessage(DSC_MSG *msg)");
const DispatchMessageW = user32.func("intptr __stdcall DispatchMessageW(DSC_MSG *msg)");
const GlobalAlloc = kernel32.func("void * __stdcall GlobalAlloc(uint32 flags, uintptr size)");
const GlobalLock = kernel32.func("void * __stdcall GlobalLock(void *memory)");
const GlobalUnlock = kernel32.func("bool __stdcall GlobalUnlock(void *memory)");
const GlobalSize = kernel32.func("uintptr __stdcall GlobalSize(void *memory)");
const GlobalFree = kernel32.func("void * __stdcall GlobalFree(void *memory)");
const RtlMoveMemory = kernel32.func("void __stdcall RtlMoveMemory(void *to, void *from, uintptr size)");

const HWND_MESSAGE = -3;
const GMEM_MOVEABLE = 0x2;
const PM_REMOVE = 0x1;
const CF_UNICODETEXT = 13,
  CF_HDROP = 15,
  CF_DIBV5 = 17;

export interface ClipRead {
  items: ClipItem[];
  /** The program that copied asked to keep it out of history, the cloud and clipboard tools: a password, usually. */
  private: boolean;
  /** Files were copied; they stay here. */
  files: boolean;
}

function bytesOf(handle: unknown, max: number): Buffer | null {
  const size = Number(GlobalSize(handle));
  if (!size || size > max) return null;
  const pointer = GlobalLock(handle);
  if (!pointer) return null;
  try {
    const out = Buffer.allocUnsafe(size);
    RtlMoveMemory(out, pointer, size);
    return out;
  } finally {
    GlobalUnlock(handle);
  }
}

export class NativeClipboard {
  private hwnd: unknown;
  private readonly ids: Record<ClipFormat, number>;
  private readonly marks: { exclude: number; ignore: number; history: number; cloud: number };
  private readonly msg = {};

  constructor() {
    this.hwnd = CreateWindowExW(0, "STATIC", "DeskSwitch clipboard", 0, 0, 0, 0, 0, HWND_MESSAGE, null, null, null);
    if (!this.hwnd) throw new Error("CreateWindowExW");
    const register = (name: string) => RegisterClipboardFormatW(name) as number;
    this.ids = { text: CF_UNICODETEXT, html: register("HTML Format"), rtf: register("Rich Text Format"), png: register("PNG"), dib: CF_DIBV5 };
    this.marks = {
      exclude: register("ExcludeClipboardContentFromMonitorProcessing"),
      ignore: register("Clipboard Viewer Ignore"),
      history: register("CanIncludeInClipboardHistory"),
      cloud: register("CanUploadToCloudClipboard"),
    };
  }

  sequence(): number {
    return GetClipboardSequenceNumber() as number;
  }

  /** Answers the messages Windows sends the clipboard owner. */
  pump() {
    while (PeekMessageW(this.msg, null, 0, 0, PM_REMOVE)) {
      TranslateMessage(this.msg);
      DispatchMessageW(this.msg);
    }
  }

  /** What is on the clipboard now, or null when another program holds it open. */
  read(): ClipRead | null {
    if (!this.hwnd || !OpenClipboard(this.hwnd)) return null;
    try {
      if (this.marked()) return { items: [], private: true, files: false };
      const items: ClipItem[] = [];
      let budget: number = clipLimits.raw;
      for (const format of ["text", "html", "rtf", "png", "dib"] as const) {
        if (!IsClipboardFormatAvailable(this.ids[format])) continue;
        const handle = GetClipboardData(this.ids[format]);
        const data = handle ? bytesOf(handle, budget) : null;
        if (!data) continue;
        const trimmed = trimFormat(format, data);
        if (!trimmed.length) continue;
        items.push({ format, data: trimmed });
        budget -= trimmed.length;
      }
      return { items, private: false, files: !items.length && IsClipboardFormatAvailable(CF_HDROP) };
    } finally {
      CloseClipboard();
    }
  }

  /** Puts these formats on the clipboard in place of what was there. False when nothing could be written. */
  write(items: ClipItem[]): boolean {
    if (!this.hwnd || !OpenClipboard(this.hwnd)) return false;
    let written = 0;
    try {
      if (!EmptyClipboard()) return false;
      for (const item of items) {
        const data = withTerminator(item.format, item.data);
        const memory = GlobalAlloc(GMEM_MOVEABLE, data.length);
        if (!memory) continue;
        const pointer = GlobalLock(memory);
        if (!pointer) {
          GlobalFree(memory);
          continue;
        }
        RtlMoveMemory(pointer, data, data.length);
        GlobalUnlock(memory);
        // On success the memory belongs to Windows; otherwise it is still ours to free.
        if (SetClipboardData(this.ids[item.format], memory)) written++;
        else GlobalFree(memory);
      }
    } finally {
      CloseClipboard();
    }
    return written > 0;
  }

  close() {
    if (this.hwnd) DestroyWindow(this.hwnd);
    this.hwnd = null;
  }

  // The marks Windows' own clipboard history honours: present, or a DWORD set to zero.
  private marked() {
    if (IsClipboardFormatAvailable(this.marks.exclude) || IsClipboardFormatAvailable(this.marks.ignore)) return true;
    for (const format of [this.marks.history, this.marks.cloud]) {
      if (!IsClipboardFormatAvailable(format)) continue;
      const handle = GetClipboardData(format);
      const value = handle ? bytesOf(handle, 64) : null;
      if (value && value.length >= 4 && value.readUInt32LE(0) === 0) return true;
    }
    return false;
  }
}
