import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_ICO = path.resolve(__dirname, '..', 'assets', 'icon.ico');

type RGBA = [number, number, number, number];

function renderLogoPng(size: number): Buffer {
  const png = new PNG({ width: size, height: size });
  const grid = 32;
  const scale = size / grid;

  const pixels: RGBA[][] = Array.from({ length: grid }, () =>
    Array.from({ length: grid }, () => [0, 0, 0, 0] as RGBA)
  );

  const set = (x: number, y: number, c: RGBA) => {
    if (x >= 0 && x < grid && y >= 0 && y < grid) pixels[y][x] = c;
  };
  const rect = (x: number, y: number, w: number, h: number, c: RGBA) => {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) set(x + dx, y + dy, c);
    }
  };

  // Rounded pixel-art dark card (#0D1117)
  const bg: RGBA = [13, 17, 23, 255];
  rect(3, 2, 26, 28, bg);
  rect(2, 3, 28, 26, bg);

  // Crisp pixel > arrow rows
  const arrowColors: RGBA[] = [
    [56, 189, 248, 255],
    [78, 168, 247, 255],
    [104, 148, 246, 255],
    [133, 131, 246, 255],
    [167, 123, 248, 255],
    [196, 110, 244, 255],
    [206, 101, 223, 255],
    [216, 92, 200, 255],
    [225, 83, 179, 255],
    [231, 77, 162, 255],
    [236, 72, 153, 255],
  ];
  const arrowOffsets = [8, 9, 10, 11, 12, 13, 12, 11, 10, 9, 8];
  const shadow: RGBA = [22, 28, 40, 255];

  for (let i = 0; i < arrowOffsets.length; i++) {
    rect(arrowOffsets[i] + 1, 10 + i + 1, 3, 1, shadow);
    rect(arrowOffsets[i], 10 + i, 3, 1, arrowColors[i]);
  }

  // Pixel _ cursor
  rect(18, 19, 6, 2, [56, 189, 248, 255]);

  for (let py = 0; py < size; py++) {
    const gy = Math.min(grid - 1, Math.floor(py / scale));
    for (let px = 0; px < size; px++) {
      const gx = Math.min(grid - 1, Math.floor(px / scale));
      const [r, g, b, a] = pixels[gy][gx];
      const idx = (py * size + px) << 2;
      png.data[idx] = r;
      png.data[idx + 1] = g;
      png.data[idx + 2] = b;
      png.data[idx + 3] = a;
    }
  }

  return PNG.sync.write(png);
}

/** Packs multiple PNG images into a valid Windows .ico container (Vista+ PNG-in-ICO format). */
function buildIco(sizes: number[]): Buffer {
  const pngs = sizes.map((s) => ({ size: s, data: renderLogoPng(s) }));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type = 1 (ICO)
  header.writeUInt16LE(pngs.length, 4);

  const dirEntries: Buffer[] = [];
  let offset = 6 + pngs.length * 16;

  for (const item of pngs) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(item.size >= 256 ? 0 : item.size, 0); // 0 means 256px
    entry.writeUInt8(item.size >= 256 ? 0 : item.size, 1);
    entry.writeUInt8(0, 2); // Color palette
    entry.writeUInt8(0, 3); // Reserved
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(item.data.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += item.data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngs.map((p) => p.data)]);
}

const ico = buildIco([256, 64, 32, 16]);
fs.mkdirSync(path.dirname(OUT_ICO), { recursive: true });
fs.writeFileSync(OUT_ICO, ico);
console.log(`Generated ${OUT_ICO} (${(ico.length / 1024).toFixed(1)} KB)`);
