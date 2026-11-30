// Draws the DeskSwitch mark into the icons the app ships, without image dependencies:
// - build/icon.png: window, taskbar and installer, the mark in light ink on a dark rounded tile (256 px);
// - build/tray-{dark,light}-{16,24,32}.png: the tray, bare, in light ink for a dark taskbar and dark ink for a light one;
// - build/tray-awake-{dark,light}-{16,24,32}.png: the same with the second screen in blue, while Keep awake holds.
// The mark: a switch whose round pivot sends a curved line to one of two landscape screens; the linked screen is lit.
// Its geometry is the same 32-unit drawing as the Mark in src/renderer/icons.tsx.
import { mkdir, writeFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";

const dark = [0x1c, 0x1b, 0x19],
  light = [0xf1, 0xee, 0xe9],
  red = [0xe2, 0x3d, 0x37];
// Keep awake on the tray: the screen that is not linked turns blue, a lighter one on the dark taskbar.
const awakeBlue = { dark: [0x56, 0xa8, 0xf5], light: [0x1c, 0x6d, 0xd0] };

// The line: in from the left to the pivot, then a curve up to the top screen.
function bezier(p0, p1, p2, p3, steps = 32) {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps,
      u = 1 - t;
    return [0, 1].map((axis) => u * u * u * p0[axis] + 3 * u * u * t * p1[axis] + 3 * u * t * t * p2[axis] + t * t * t * p3[axis]);
  });
}
const line = [[2, 16], ...bezier([8, 16], [12, 16], [12.5, 9.25], [16.5, 9.25]), [18, 9.25]];
const screens = { top: [17, 5, 13, 8.5], bottom: [17, 18.5, 13, 8.5] };
const screenRadius = 2.4,
  pivot = { x: 8, y: 16, r: 3.3 };

// Signed distances, negative inside.
function box(x, y, left, top, width, height, radius) {
  const right = left + width,
    bottom = top + height;
  const dx = Math.max(left + radius - x, 0, x - (right - radius)),
    dy = Math.max(top + radius - y, 0, y - (bottom - radius));
  return Math.hypot(dx, dy) - radius;
}
function segment(x, y, [ax, ay], [bx, by]) {
  const vx = bx - ax,
    vy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(x - ax - t * vx, y - ay - t * vy);
}
function onLine(x, y) {
  let best = Infinity;
  for (let index = 1; index < line.length; index++) best = Math.min(best, segment(x, y, line[index - 1], line[index]));
  return best;
}

// One point of the mark, in its own 32-unit space: the color there, or null.
function mark(x, y, ink, stroke, second = ink) {
  if (box(x, y, ...screens.top, screenRadius) <= 0) return red;
  if (box(x, y, ...screens.bottom, screenRadius) <= 0) return second;
  if (Math.hypot(x - pivot.x, y - pivot.y) <= pivot.r) return ink;
  if (onLine(x, y) <= stroke / 2) return ink;
  return null;
}

function png(size, sample, samples = 4) {
  const pixels = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let r = 0,
        g = 0,
        b = 0,
        covered = 0;
      for (let j = 0; j < samples; j++)
        for (let i = 0; i < samples; i++) {
          const color = sample(x + (i + 0.5) / samples, y + (j + 0.5) / samples);
          if (!color) continue;
          r += color[0];
          g += color[1];
          b += color[2];
          covered++;
        }
      const at = y * (size * 4 + 1) + 1 + x * 4;
      if (covered) pixels.set([Math.round(r / covered), Math.round(g / covered), Math.round(b / covered), Math.round((covered * 255) / samples ** 2)], at);
    }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", deflateSync(pixels)), chunk("IEND", Buffer.alloc(0))]);
}
const table = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]),
    out = Buffer.alloc(body.length + 8);
  let crc = 0xffffffff;
  for (const byte of body) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, body.length + 4);
  return out;
}

await mkdir("build", { recursive: true });
// The tile: the mark at 70 % of a rounded dark square, as the taskbar shows apps.
const tileScale = 256 / 32;
await writeFile(
  "build/icon.png",
  png(256, (x, y) => {
    if (box(x, y, 8, 8, 240, 240, 44) > 0) return null;
    return mark((x / tileScale - 4.8) / 0.7, (y / tileScale - 4.8) / 0.7, light, 2.8) ?? dark;
  }),
);
console.log("build/icon.png");
// The tray: the mark alone, with a heavier line at the smallest size so it does not break up.
for (const [theme, ink] of [
  ["dark", light],
  ["light", dark],
])
  for (const size of [16, 24, 32]) {
    const stroke = size <= 16 ? 3.8 : size <= 24 ? 3.3 : 3;
    for (const [name, second] of [
      [`tray-${theme}`, ink],
      [`tray-awake-${theme}`, awakeBlue[theme]],
    ]) {
      await writeFile(
        `build/${name}-${size}.png`,
        png(size, (x, y) => mark((x * 32) / size, (y * 32) / size, ink, stroke, second), 8),
      );
      console.log(`build/${name}-${size}.png`);
    }
  }
