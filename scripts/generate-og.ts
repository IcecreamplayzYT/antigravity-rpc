import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_PNG = path.resolve(__dirname, '..', 'docs', 'og.png');

const W = 1200;
const H = 630;
type RGBA = [number, number, number, number];

// Compact 5x7 crisp bitmap font for clean, zero-dependency OG rendering
const FONT: Record<string, string[]> = {
  A: ['.XXX.', 'X...X', 'X...X', 'XXXXX', 'X...X', 'X...X', 'X...X'],
  B: ['XXXX.', 'X...X', 'X...X', 'XXXX.', 'X...X', 'X...X', 'XXXX.'],
  C: ['.XXXX', 'X....', 'X....', 'X....', 'X....', 'X....', '.XXXX'],
  D: ['XXXX.', 'X...X', 'X...X', 'X...X', 'X...X', 'X...X', 'XXXX.'],
  E: ['XXXXX', 'X....', 'X....', 'XXXX.', 'X....', 'X....', 'XXXXX'],
  F: ['XXXXX', 'X....', 'X....', 'XXXX.', 'X....', 'X....', 'X....'],
  G: ['.XXXX', 'X....', 'X....', 'X..XX', 'X...X', 'X...X', '.XXXX'],
  H: ['X...X', 'X...X', 'X...X', 'XXXXX', 'X...X', 'X...X', 'X...X'],
  I: ['.XXX.', '..X..', '..X..', '..X..', '..X..', '..X..', '.XXX.'],
  J: ['..XXX', '...X.', '...X.', '...X.', 'X..X.', 'X..X.', '.XX..'],
  K: ['X...X', 'X..X.', 'X.X..', 'XX...', 'X.X..', 'X..X.', 'X...X'],
  L: ['X....', 'X....', 'X....', 'X....', 'X....', 'X....', 'XXXXX'],
  M: ['X...X', 'XX.XX', 'X.X.X', 'X...X', 'X...X', 'X...X', 'X...X'],
  N: ['X...X', 'XX..X', 'X.X.X', 'X..XX', 'X...X', 'X...X', 'X...X'],
  O: ['.XXX.', 'X...X', 'X...X', 'X...X', 'X...X', 'X...X', '.XXX.'],
  P: ['XXXX.', 'X...X', 'X...X', 'XXXX.', 'X....', 'X....', 'X....'],
  Q: ['.XXX.', 'X...X', 'X...X', 'X...X', 'X.X.X', 'X..X.', '.XX.X'],
  R: ['XXXX.', 'X...X', 'X...X', 'XXXX.', 'X.X..', 'X..X.', 'X...X'],
  S: ['.XXXX', 'X....', 'X....', '.XXX.', '....X', '....X', 'XXXX.'],
  T: ['XXXXX', '..X..', '..X..', '..X..', '..X..', '..X..', '..X..'],
  U: ['X...X', 'X...X', 'X...X', 'X...X', 'X...X', 'X...X', '.XXX.'],
  V: ['X...X', 'X...X', 'X...X', 'X...X', 'X...X', '.X.X.', '..X..'],
  W: ['X...X', 'X...X', 'X...X', 'X...X', 'X.X.X', 'XX.XX', 'X...X'],
  X: ['X...X', 'X...X', '.X.X.', '..X..', '.X.X.', 'X...X', 'X...X'],
  Y: ['X...X', 'X...X', '.X.X.', '..X..', '..X..', '..X..', '..X..'],
  Z: ['XXXXX', '....X', '...X.', '..X..', '.X...', 'X....', 'XXXXX'],
  '0': ['.XXX.', 'X..XX', 'X.X.X', 'X.X.X', 'XX..X', 'X...X', '.XXX.'],
  '1': ['..X..', '.XX..', '..X..', '..X..', '..X..', '..X..', '.XXX.'],
  '2': ['.XXX.', 'X...X', '....X', '..XX.', '.X...', 'X....', 'XXXXX'],
  '3': ['XXXX.', '....X', '....X', '.XXX.', '....X', '....X', 'XXXX.'],
  '4': ['X...X', 'X...X', 'X...X', 'XXXXX', '....X', '....X', '....X'],
  '5': ['XXXXX', 'X....', 'XXXX.', '....X', '....X', 'X...X', '.XXX.'],
  '6': ['.XXX.', 'X....', 'XXXX.', 'X...X', 'X...X', 'X...X', '.XXX.'],
  '7': ['XXXXX', '....X', '...X.', '..X..', '.X...', '.X...', '.X...'],
  '8': ['.XXX.', 'X...X', 'X...X', '.XXX.', 'X...X', 'X...X', '.XXX.'],
  '9': ['.XXX.', 'X...X', 'X...X', '.XXXX', '....X', '...X.', '.XX..'],
  '-': ['.....', '.....', '.....', 'XXXXX', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.XX..', '.XX..'],
  '/': ['....X', '...X.', '...X.', '..X..', '.X...', '.X...', 'X....'],
  '@': ['.XXX.', 'X...X', 'X.XXX', 'X.X.X', 'X.XXX', 'X....', '.XXXX'],
  '>': ['X....', '.X...', '..X..', '...X.', '..X..', '.X...', 'X....'],
  '&': ['.XX..', 'X..X.', '.XX..', '.X.X.', 'X...X', 'X..X.', '.XX.X'],
  '+': ['.....', '..X..', '..X..', 'XXXXX', '..X..', '..X..', '.....'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};

const png = new PNG({ width: W, height: H });

function fillRect(x: number, y: number, w: number, h: number, c: RGBA) {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(W, Math.round(x + w));
  const y1 = Math.min(H, Math.round(y + h));
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const idx = (py * W + px) << 2;
      png.data[idx] = c[0];
      png.data[idx + 1] = c[1];
      png.data[idx + 2] = c[2];
      png.data[idx + 3] = c[3];
    }
  }
}

function strokeRect(x: number, y: number, w: number, h: number, t: number, c: RGBA) {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}

function drawText(text: string, x: number, y: number, scale: number, c: RGBA) {
  let cursor = x;
  for (const ch of text.toUpperCase()) {
    const glyph = FONT[ch] ?? FONT[' '];
    for (let gy = 0; gy < glyph.length; gy++) {
      for (let gx = 0; gx < glyph[gy].length; gx++) {
        if (glyph[gy][gx] === 'X') {
          fillRect(cursor + gx * scale, y + gy * scale, scale, scale, c);
        }
      }
    }
    cursor += 6 * scale;
  }
}

function drawPixelLogo(ox: number, oy: number, pixelSize: number) {
  // Card background
  fillRect(ox + pixelSize, oy, 30 * pixelSize, 32 * pixelSize, [13, 17, 23, 255]);
  fillRect(ox, oy + pixelSize, 32 * pixelSize, 30 * pixelSize, [13, 17, 23, 255]);
  strokeRect(ox, oy, 32 * pixelSize, 32 * pixelSize, 2, [34, 38, 56, 255]);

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
    fillRect(ox + (arrowOffsets[i] + 1) * pixelSize, oy + (10 + i + 1) * pixelSize, 3 * pixelSize, pixelSize, shadow);
    fillRect(ox + arrowOffsets[i] * pixelSize, oy + (10 + i) * pixelSize, 3 * pixelSize, pixelSize, arrowColors[i]);
  }
  fillRect(ox + 18 * pixelSize, oy + 19 * pixelSize, 6 * pixelSize, 2 * pixelSize, [56, 189, 248, 255]);
}

const SUPABASE_URL = 'https://epophbfakokezttltugg.supabase.co';
const SUPABASE_KEY = 'sb_publishable_-atluB9CS8PiJQEl5FWxpw_zp0Rl4_O';

function formatCompact(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1).replace(/\.0$/, '')}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(n));
}

async function fetchLiveStats(): Promise<{ hours: number; weeklyTokens: number }> {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/antigrav_leaderboard?select=weekly_tokens,total_seconds&limit=500`,
      {
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
      }
    );
    if (res.ok) {
      const rows = (await res.json()) as Array<{ total_seconds?: number; weekly_tokens?: number }>;
      if (rows.length > 0) {
        const totalSecs = rows.reduce((sum, r) => sum + (Number(r.total_seconds) || 0), 0);
        const totalToks = rows.reduce((sum, r) => sum + (Number(r.weekly_tokens) || 0), 0);
        return {
          hours: Math.round(totalSecs / 3600),
          weeklyTokens: totalToks,
        };
      }
    }
  } catch {
    // Fallback if offline
  }
  return { hours: 0, weeklyTokens: 0 };
}

function drawTextCentered(text: string, boxX: number, boxY: number, boxW: number, boxH: number, scale: number, c: RGBA) {
  const textW = text.length * 6 * scale - scale;
  const textH = 7 * scale;
  const x = boxX + Math.floor((boxW - textW) / 2);
  const y = boxY + Math.floor((boxH - textH) / 2);
  drawText(text, x, y, scale, c);
}

async function main() {
  const stats = await fetchLiveStats();
  const weeklyLabel = `${formatCompact(stats.weeklyTokens)} TOKENS THIS WEEK`;
  const hoursLabel = `${stats.hours}H SESSION TIME`;

  // 1. Pure flat dark background (#08090E)
  fillRect(0, 0, W, H, [8, 9, 14, 255]);

  // 2. Main container card (#0F111A + crisp border #222638)
  fillRect(48, 44, W - 96, H - 88, [15, 17, 26, 255]);
  strokeRect(48, 44, W - 96, H - 88, 2, [34, 38, 56, 255]);

  // 3. Pixel-art logo on the left
  drawPixelLogo(96, 110, 7);

  // 4. Title & Subtitle
  drawText('ANTIGRAV-RPC', 360, 120, 9, [238, 241, 248, 255]);
  drawText('DISCORD RICH PRESENCE FOR', 360, 205, 4, [139, 148, 173, 255]);
  drawText('ANTIGRAVITY & GEMINI CLI', 360, 245, 4, [139, 148, 173, 255]);

  // 5. Weekly Stats Cards (live from Supabase, centered with generous padding)
  fillRect(96, 366, 520, 92, [8, 9, 14, 255]);
  strokeRect(96, 366, 520, 92, 2, [34, 38, 56, 255]);
  drawTextCentered(weeklyLabel, 96, 366, 520, 92, 3, [56, 189, 248, 255]);

  fillRect(636, 366, 468, 92, [8, 9, 14, 255]);
  strokeRect(636, 366, 468, 92, 2, [34, 38, 56, 255]);
  drawTextCentered(hoursLabel, 636, 366, 468, 92, 3, [52, 211, 153, 255]);

  // 6. npm Install Command Bar at bottom
  fillRect(96, 480, 1008, 76, [8, 9, 14, 255]);
  strokeRect(96, 480, 1008, 76, 2, [66, 133, 244, 255]);
  drawTextCentered('> NPX ANTIGRAV-RPC@LATEST SETUP', 96, 480, 1008, 76, 4, [238, 241, 248, 255]);

  fs.mkdirSync(path.dirname(OUT_PNG), { recursive: true });
  fs.writeFileSync(OUT_PNG, PNG.sync.write(png));
  console.log(`Generated live OG image -> ${OUT_PNG} (${weeklyLabel} | ${hoursLabel})`);
}

main();
