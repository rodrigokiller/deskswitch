import koffi from "koffi";
import type { KeyStroke, MouseButton, Point } from "../../shared/input";

// Low-level keyboard and mouse hooks for the input process. Windows calls them on the thread that installed them, while
// that thread pumps messages, and drops a hook whose callback keeps it waiting: callbacks only read the event, decide
// pass or swallow, and hand it on. The pump waits for input in short slices so the process can still hear the app.

const user32 = koffi.load("user32.dll");
const kernel32 = koffi.load("kernel32.dll");
const POINT = koffi.struct("DS_POINT", { x: "long", y: "long" });
const MSLLHOOKSTRUCT = koffi.struct("DS_MSLLHOOKSTRUCT", { pt: POINT, mouseData: "uint32", flags: "uint32", time: "uint32", extra: "uintptr" });
const KBDLLHOOKSTRUCT = koffi.struct("DS_KBDLLHOOKSTRUCT", { vkCode: "uint32", scanCode: "uint32", flags: "uint32", time: "uint32", extra: "uintptr" });
const MSG = koffi.struct("DS_MSG", { hwnd: "void *", message: "uint32", wParam: "uintptr", lParam: "intptr", time: "uint32", pt: POINT, priv: "uint32" });
const HookProc = koffi.proto("intptr __stdcall DS_HookProc(int code, uintptr wParam, void *lParam)");

const SetWindowsHookExW = user32.func("void * __stdcall SetWindowsHookExW(int id, DS_HookProc *proc, void *module, uint32 thread)");
const UnhookWindowsHookEx = user32.func("bool __stdcall UnhookWindowsHookEx(void *hook)");
const CallNextHookEx = user32.func("intptr __stdcall CallNextHookEx(void *hook, int code, uintptr wParam, void *lParam)");
const GetModuleHandleW = kernel32.func("void * __stdcall GetModuleHandleW(const char16_t *name)");
const PeekMessageW = user32.func("bool __stdcall PeekMessageW(_Out_ DS_MSG *msg, void *hwnd, uint32 low, uint32 high, uint32 remove)");
const TranslateMessage = user32.func("bool __stdcall TranslateMessage(DS_MSG *msg)");
const DispatchMessageW = user32.func("intptr __stdcall DispatchMessageW(DS_MSG *msg)");
const MsgWaitForMultipleObjectsEx = user32.func("uint32 __stdcall MsgWaitForMultipleObjectsEx(uint32 count, void *handles, uint32 ms, uint32 mask, uint32 flags)");
const SetCursorPos = user32.func("bool __stdcall SetCursorPos(int x, int y)");
const GetCursorPos = user32.func("bool __stdcall GetCursorPos(_Out_ DS_POINT *point)");
const CLIP_RECT = koffi.struct("DS_CLIP_RECT", { left: "long", top: "long", right: "long", bottom: "long" });
const GetClipCursor = user32.func("bool __stdcall GetClipCursor(_Out_ DS_CLIP_RECT *rect)");
const GetSystemMetrics = user32.func("int __stdcall GetSystemMetrics(int index)");
const SetProcessDpiAwarenessContext = user32.func("bool __stdcall SetProcessDpiAwarenessContext(intptr context)");

const WH_KEYBOARD_LL = 13,
  WH_MOUSE_LL = 14;
const LLMHF_INJECTED = 0x1,
  LLKHF_EXTENDED = 0x1,
  LLKHF_INJECTED = 0x10,
  LLKHF_UP = 0x80;
const QS_ALLINPUT = 0x4ff,
  MWMO_INPUTAVAILABLE = 0x4,
  PM_REMOVE = 0x1;

export type HookEvent =
  { kind: "move"; point: Point } | { kind: "button"; button: MouseButton; down: boolean } | { kind: "wheel"; delta: number; horizontal: boolean } | { kind: "key"; key: KeyStroke; down: boolean };
/** Return true to swallow the event: the rest of Windows never sees it. Injected events are never offered. */
export type HookListener = (event: HookEvent) => boolean;

const buttons: Record<number, [MouseButton, boolean]> = {
  0x201: ["left", true],
  0x202: ["left", false],
  0x204: ["right", true],
  0x205: ["right", false],
  0x207: ["middle", true],
  0x208: ["middle", false],
};

export class InputHooks {
  private mouse: unknown = null;
  private keyboard: unknown = null;
  private registered: ReturnType<typeof koffi.register>[] = [];
  private closed = false;
  private readonly message = {};

  constructor(private readonly listener: HookListener) {
    // Hook coordinates, SetCursorPos and the app's display layout all in physical pixels.
    SetProcessDpiAwarenessContext(-4);
  }

  /** Installs both hooks; false when Windows refused one. */
  start() {
    if (this.mouse || this.closed) return !!this.mouse;
    const module = GetModuleHandleW(null);
    const onMouse = koffi.register((code: number, wParam: number | bigint, lParam: unknown) => {
      if (code >= 0) {
        const info = koffi.decode(lParam, MSLLHOOKSTRUCT) as { pt: Point; mouseData: number; flags: number };
        const event = info.flags & LLMHF_INJECTED ? null : mouseEvent(Number(wParam), info);
        if (event && this.listener(event)) return 1;
      }
      return CallNextHookEx(null, code, wParam, lParam);
    }, koffi.pointer(HookProc));
    const onKey = koffi.register((code: number, wParam: number | bigint, lParam: unknown) => {
      if (code >= 0) {
        const info = koffi.decode(lParam, KBDLLHOOKSTRUCT) as { vkCode: number; scanCode: number; flags: number };
        if (!(info.flags & LLKHF_INJECTED)) {
          const key = { vk: info.vkCode, scan: info.scanCode, extended: !!(info.flags & LLKHF_EXTENDED) };
          if (this.listener({ kind: "key", key, down: !(info.flags & LLKHF_UP) })) return 1;
        }
      }
      return CallNextHookEx(null, code, wParam, lParam);
    }, koffi.pointer(HookProc));
    this.registered = [onMouse, onKey];
    this.mouse = SetWindowsHookExW(WH_MOUSE_LL, onMouse, module, 0);
    this.keyboard = SetWindowsHookExW(WH_KEYBOARD_LL, onKey, module, 0);
    if (!this.mouse || !this.keyboard) {
      this.stop();
      return false;
    }
    return true;
  }

  /** One slice of the pump: waits up to `ms` for input, then lets the hooks run. */
  pump(ms: number) {
    MsgWaitForMultipleObjectsEx(0, null, ms, QS_ALLINPUT, MWMO_INPUTAVAILABLE);
    while (PeekMessageW(this.message, null, 0, 0, PM_REMOVE)) {
      TranslateMessage(this.message);
      DispatchMessageW(this.message);
    }
  }

  cursor(): Point {
    const point = { x: 0, y: 0 };
    GetCursorPos(point);
    return point;
  }
  place(point: Point) {
    SetCursorPos(Math.round(point.x), Math.round(point.y));
  }
  /** A program confined the cursor to part of the screens: with nothing confining it, Windows answers all of them. */
  confined() {
    const rect = { left: 0, top: 0, right: 0, bottom: 0 };
    if (!GetClipCursor(rect)) return false;
    const left = GetSystemMetrics(76),
      top = GetSystemMetrics(77);
    return rect.left > left || rect.top > top || rect.right < left + GetSystemMetrics(78) || rect.bottom < top + GetSystemMetrics(79);
  }

  stop() {
    if (this.mouse) UnhookWindowsHookEx(this.mouse);
    if (this.keyboard) UnhookWindowsHookEx(this.keyboard);
    this.mouse = this.keyboard = null;
    for (const callback of this.registered) koffi.unregister(callback);
    this.registered = [];
  }
  close() {
    this.closed = true;
    this.stop();
  }
}

function mouseEvent(message: number, info: { pt: Point; mouseData: number }): HookEvent | null {
  if (message === 0x200) return { kind: "move", point: info.pt };
  const button = buttons[message];
  if (button) return { kind: "button", button: button[0], down: button[1] };
  // X buttons: the high word says which one.
  if (message === 0x20b || message === 0x20c) return { kind: "button", button: info.mouseData >>> 16 === 2 ? "x2" : "x1", down: message === 0x20b };
  // Wheels: a signed high word.
  if (message === 0x20a || message === 0x20e) return { kind: "wheel", delta: (info.mouseData >> 16) | 0, horizontal: message === 0x20e };
  return null;
}
