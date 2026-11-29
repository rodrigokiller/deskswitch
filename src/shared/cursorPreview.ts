import type { Bounds } from "./monitor";

export type CursorEdge = "left" | "right" | "top" | "bottom";

export interface DesktopRectangle extends Bounds {
  id: string;
}

interface Crossing {
  edge: CursorEdge;
  target: string;
  boundary: number;
  start: number;
  end: number;
}

const edges = ["left", "right", "top", "bottom"] as const;

export function cursorCrossings(origin: DesktopRectangle, screens: DesktopRectangle[]): Crossing[] {
  const crossings: Crossing[] = [];
  for (const edge of edges) {
    const horizontal = edge === "top" || edge === "bottom";
    const before = edge === "left" || edge === "top";
    const axis = horizontal ? "y" : "x";
    const size = horizontal ? "height" : "width";
    const cross = horizontal ? "x" : "y";
    const extent = horizontal ? "width" : "height";
    const boundary = before ? origin[axis] : origin[axis] + origin[size];
    for (const screen of screens) {
      if (screen.id === origin.id) continue;
      const facing = before ? screen[axis] + screen[size] : screen[axis];
      if (facing !== boundary) continue;
      const start = Math.max(origin[cross], screen[cross]);
      const end = Math.min(origin[cross] + origin[extent], screen[cross] + screen[extent]);
      if (start < end) crossings.push({ edge, target: screen.id, boundary, start, end });
    }
  }
  return crossings;
}
