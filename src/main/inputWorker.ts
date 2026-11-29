import { clampToDesktop, crossing, type Crossing, type KeyStroke, type MouseButton, type Point, type Portal, type ScreenRect, type Side } from "../shared/input";
import type { HookEvent } from "./native/inputHooks";

// The input process: keyboard and mouse hooks of the computer in use, in a process of their own so the window and the
// main process never hold them up. Watching, it only follows the cursor and says when it crosses to another computer;
// sending, it swallows every event, keeps the cursor parked where it left and hands the events to the main process.

export interface Zones {
  screens: ScreenRect[];
  portals: Portal[];
  neighbors: { peer: string; side: Side }[];
}
export type CaptureCommand =
  | { cmd: "start" }
  | { cmd: "zones"; zones: Zones }
  /** Start sending: swallow everything, cursor parked here. */
  | { cmd: "forward"; park: Point }
  /** Stop sending; the cursor goes back here, or stays where it is. */
  | { cmd: "stop"; place: Point | null }
  /** Following the screens: the next touch of mouse or keyboard starts sending. */
  | { cmd: "arm"; on: boolean };
export type CaptureEvent =
  | { k: "ready" }
  | { k: "failed" }
  | { k: "cross"; crossing: Crossing }
  | { k: "touch"; park: Point }
  | { k: "delta"; dx: number; dy: number }
  | { k: "button"; button: MouseButton; down: boolean }
  | { k: "wheel"; delta: number; horizontal: boolean }
  | { k: "key"; key: KeyStroke; down: boolean };

const flushMs = 4;
const post = (event: CaptureEvent) => process.parentPort.postMessage(event);

let hooks: import("./native/inputHooks").InputHooks | null = null;
let zones: Zones = { screens: [], portals: [], neighbors: [] };
let mode: "watch" | "forward" = "watch";
let armed = false;
let park: Point = { x: 0, y: 0 };
let last: Point | null = null;
const held = new Set<MouseButton>();
let dx = 0,
  dy = 0,
  flushed = 0;

function flush() {
  if (!dx && !dy) return;
  post({ k: "delta", dx, dy });
  dx = dy = 0;
  flushed = performance.now();
}
function startForward(at: Point) {
  mode = "forward";
  armed = false;
  park = at;
  dx = dy = 0;
  hooks?.place(at);
}

function onEvent(event: HookEvent): boolean {
  if (mode === "forward") {
    if (event.kind === "move") {
      // Swallowed, so the cursor stays parked: each event is a step away from the park.
      dx += event.point.x - park.x;
      dy += event.point.y - park.y;
      if (performance.now() - flushed >= flushMs) flush();
      return true;
    }
    flush();
    if (event.kind === "button") post({ k: "button", button: event.button, down: event.down });
    else if (event.kind === "wheel") post({ k: "wheel", delta: event.delta, horizontal: event.horizontal });
    else post({ k: "key", key: event.key, down: event.down });
    return true;
  }
  if (armed) {
    const at = hooks?.cursor() ?? { x: 0, y: 0 };
    startForward(at);
    post({ k: "touch", park: at });
    return true;
  }
  if (event.kind === "button") {
    if (event.down) held.add(event.button);
    else held.delete(event.button);
    return false;
  }
  if (event.kind !== "move") return false;
  const from = last ?? event.point;
  last = zones.screens.length ? clampToDesktop(zones.screens, event.point) : event.point;
  // Never while dragging: a button would stay down on one side.
  if (held.size || !zones.screens.length) return false;
  const crossed = crossing(zones.screens, zones.portals, zones.neighbors, from, event.point);
  if (!crossed) return false;
  startForward(crossed.park);
  post({ k: "cross", crossing: crossed });
  return true;
}

function pump() {
  if (!hooks) return;
  hooks.pump(8);
  if (mode === "forward" && performance.now() - flushed >= flushMs) flush();
  setImmediate(pump);
}

process.parentPort.on("message", ({ data }: { data: CaptureCommand }) => {
  if (data.cmd === "start") {
    if (hooks) return post({ k: "ready" });
    void import("./native/inputHooks").then(({ InputHooks }) => {
      hooks = new InputHooks(onEvent);
      if (!hooks.start()) {
        hooks.close();
        hooks = null;
        return post({ k: "failed" });
      }
      last = hooks.cursor();
      post({ k: "ready" });
      pump();
    });
  } else if (data.cmd === "zones") zones = data.zones;
  else if (data.cmd === "forward") startForward(data.park);
  else if (data.cmd === "stop") {
    flush();
    mode = "watch";
    if (data.place) {
      hooks?.place(data.place);
      last = data.place;
    } else last = hooks?.cursor() ?? last;
  } else if (data.cmd === "arm") armed = data.on && mode === "watch";
});
process.on("exit", () => hooks?.close());
