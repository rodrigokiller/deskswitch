import assert from "node:assert/strict";
import { test } from "node:test";
import { cursorCrossings, type DesktopRectangle } from "./cursorPreview";

const desktop = { id: "desktop", x: 0, y: 0, width: 120, height: 80 };

test("preview returns only shared edge segments with positive overlap", () => {
  const neighbor = { id: "portrait", x: -40, y: -20, width: 40, height: 75 };
  const corner = { id: "corner", x: 120, y: 80, width: 30, height: 30 };
  const gap = { id: "gap", x: 121, y: 0, width: 30, height: 80 };
  const clone = { ...desktop, id: "duplicate" };
  assert.deepEqual(cursorCrossings(desktop, [desktop, neighbor, corner, gap, clone]), [{ edge: "left", target: "portrait", boundary: 0, start: 0, end: 55 }]);
});

test("preview supports two destinations on one edge and vertically stacked displays", () => {
  const screens: DesktopRectangle[] = [
    { id: "right upper", x: 120, y: 0, width: 30, height: 35 },
    { id: "right lower", x: 120, y: 35, width: 50, height: 45 },
    { id: "above", x: 30, y: -30, width: 50, height: 30 },
  ];
  assert.deepEqual(
    cursorCrossings(desktop, screens).map(({ edge, target, start, end }) => [edge, target, start, end]),
    [
      ["right", "right upper", 0, 35],
      ["right", "right lower", 35, 80],
      ["top", "above", 30, 80],
    ],
  );
});
