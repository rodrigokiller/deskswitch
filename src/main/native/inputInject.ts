import koffi from "koffi";
import type { KeyStroke, MouseButton, Point } from "../../shared/input";

// Plays keyboard and mouse events another computer sent, through SendInput: absolute moves over the whole virtual
// desktop, buttons, wheels and keys by scan code (the keyboard layout of this computer decides the character).
// Windows keeps some places out of reach of any program: Ctrl+Alt+Del, the sign-in screen and, from an app without
// administrator rights, windows that have them.

const user32 = koffi.load("user32.dll");
const MOUSEINPUT = koffi.struct("DS_MOUSEINPUT", { dx: "long", dy: "long", mouseData: "uint32", dwFlags: "uint32", time: "uint32", extra: "uintptr" });
const KEYBDINPUT = koffi.struct("DS_KEYBDINPUT", { wVk: "uint16", wScan: "uint16", dwFlags: "uint32", time: "uint32", extra: "uintptr" });
const HARDWAREINPUT = koffi.struct("DS_HARDWAREINPUT", { uMsg: "uint32", wParamL: "uint16", wParamH: "uint16" });
const INPUT = koffi.struct("DS_INPUT", { type: "uint32", u: koffi.union("DS_INPUT_UNION", { mi: MOUSEINPUT, ki: KEYBDINPUT, hi: HARDWAREINPUT }) });
const POINT = koffi.struct("DS_INJECT_POINT", { x: "long", y: "long" });
const SendInput = user32.func("uint32 __stdcall SendInput(uint32 count, DS_INPUT *inputs, int size)");
const GetSystemMetrics = user32.func("int __stdcall GetSystemMetrics(int index)");
const GetCursorPos = user32.func("bool __stdcall GetCursorPos(_Out_ DS_INJECT_POINT *point)");

const INPUT_MOUSE = 0,
  INPUT_KEYBOARD = 1;
const MOVE = 0x1,
  ABSOLUTE = 0x8000,
  VIRTUALDESK = 0x4000,
  WHEEL = 0x800,
  HWHEEL = 0x1000;
const buttonFlags: Record<MouseButton, [number, number, number]> = {
  left: [0x2, 0x4, 0],
  right: [0x8, 0x10, 0],
  middle: [0x20, 0x40, 0],
  x1: [0x80, 0x100, 1],
  x2: [0x80, 0x100, 2],
};
const KEYEVENTF_EXTENDEDKEY = 0x1,
  KEYEVENTF_KEYUP = 0x2,
  KEYEVENTF_SCANCODE = 0x8;
const size = koffi.sizeof(INPUT);

function mouse(dx: number, dy: number, mouseData: number, dwFlags: number) {
  return SendInput(1, [{ type: INPUT_MOUSE, u: { mi: { dx, dy, mouseData: mouseData >>> 0, dwFlags, time: 0, extra: 0 } } }], size) === 1;
}

/** Where the cursor is, or null when Windows will not say. It refuses while the screen in front belongs to its
 * protected desktop (the password prompt of a locked computer, Ctrl+Alt+Del, an administrator prompt): nothing a
 * program of the user sends arrives there either. */
export function cursorPosition(): Point | null {
  const point = { x: 0, y: 0 };
  return GetCursorPos(point) ? point : null;
}
/** A point of the virtual desktop, in physical pixels, as Windows takes absolute moves: 0 to 65535 each way. */
export function normalizedPoint(point: Point) {
  const left = GetSystemMetrics(76),
    top = GetSystemMetrics(77),
    width = GetSystemMetrics(78),
    height = GetSystemMetrics(79);
  return { nx: Math.round(((point.x - left) * 65535) / Math.max(width - 1, 1)), ny: Math.round(((point.y - top) * 65535) / Math.max(height - 1, 1)) };
}
/** Moves the cursor to a point of the virtual desktop, in physical pixels. */
export function injectMove(point: Point) {
  const { nx, ny } = normalizedPoint(point);
  return mouse(nx, ny, 0, MOVE | ABSOLUTE | VIRTUALDESK);
}
export function injectButton(button: MouseButton, down: boolean) {
  const [press, release, data] = buttonFlags[button];
  return mouse(0, 0, data, down ? press : release);
}
export function injectWheel(delta: number, horizontal: boolean) {
  return mouse(0, 0, delta, horizontal ? HWHEEL : WHEEL);
}
export function injectKey(key: KeyStroke, down: boolean) {
  const byScan = key.scan > 0;
  const dwFlags = (byScan ? KEYEVENTF_SCANCODE : 0) | (key.extended ? KEYEVENTF_EXTENDEDKEY : 0) | (down ? 0 : KEYEVENTF_KEYUP);
  return SendInput(1, [{ type: INPUT_KEYBOARD, u: { ki: { wVk: byScan ? 0 : key.vk, wScan: byScan ? key.scan : 0, dwFlags, time: 0, extra: 0 } } }], size) === 1;
}
