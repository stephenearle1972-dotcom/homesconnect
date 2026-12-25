// Draws the HomesConnect app icons from the site logo (public/favicon.svg:
// a teal house outline on the dark green rounded square) as PNGs into
// public/app/. No image libraries: plain Node (zlib), like CarsConnect's
// scripts/make-app-icons.mjs. Re-run after a logo change:
//   node scripts/make-app-icons.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'app');
const BG = [0x0d, 0x1b, 0x12]; // favicon.svg background (tailwind bg-dark)
const FG = [0x1a, 0x6b, 0x5c]; // favicon.svg house stroke (tailwind teal)

// The house from favicon.svg, in its 64 x 64 box: stroke width 4, round joins.
const HOUSE = [[14, 30], [32, 14], [50, 30], [50, 50], [36, 50], [36, 38], [28, 38], [28, 50], [14, 50]];
const HALF_STROKE = 2;

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

function inRoundedSquare(x, y, r) {
  const cx = Math.min(Math.max(x, r), 1 - r), cy = Math.min(Math.max(y, r), 1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r ** 2;
}
function distToSegment(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
// x, y in 0..1; scale shrinks the house about the centre (for maskable icons).
function onHouse(x, y, scale) {
  const px = 32 + (x * 64 - 32) / scale, py = 32 + (y * 64 - 32) / scale;
  for (let i = 0; i < HOUSE.length; i++) {
    if (distToSegment(px, py, HOUSE[i], HOUSE[(i + 1) % HOUSE.length]) <= HALF_STROKE) return true;
  }
  return false;
}

function draw(size, { radius, scale, bleed }) {
  const SS = 4; // 4 x 4 supersampling for smooth edges
  const buf = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let bg = 0, fg = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const x = (px + (sx + 0.5) / SS) / size, y = (py + (sy + 0.5) / SS) / size;
        if (!bleed && !inRoundedSquare(x, y, radius)) continue;
        if (onHouse(x, y, scale)) fg++; else bg++;
      }
      const cover = (bg + fg) / (SS * SS), f = fg / Math.max(1, bg + fg);
      const i = (py * size + px) * 4;
      for (let c = 0; c < 3; c++) buf[i + c] = Math.round(BG[c] * (1 - f) + FG[c] * f);
      buf[i + 3] = Math.round(cover * 255);
    }
  }
  return png(size, buf);
}

mkdirSync(OUT, { recursive: true });
const ICONS = {
  // "any" icons: the favicon exactly (rounded corners 12/64).
  'icon-192.png': [192, { radius: 12 / 64, scale: 1, bleed: false }],
  'icon-512.png': [512, { radius: 12 / 64, scale: 1, bleed: false }],
  // Android cuts maskable icons to its own shape: full-bleed, house inside the safe circle.
  'icon-maskable-512.png': [512, { radius: 0, scale: 0.85, bleed: true }],
  // iPhone rounds the corners itself and shows transparency as black: full-bleed.
  'apple-touch-icon.png': [180, { radius: 0, scale: 1, bleed: true }],
};
for (const [name, [size, opts]] of Object.entries(ICONS)) {
  writeFileSync(join(OUT, name), draw(size, opts));
  console.log('wrote public/app/' + name);
}
