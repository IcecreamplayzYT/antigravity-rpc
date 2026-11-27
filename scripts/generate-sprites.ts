import fs from 'node:fs';
import path from 'node:path';
import gifenc from 'gifenc';
import { fileURLToPath } from 'node:url';

const { GIFEncoder, quantize, applyPalette } = gifenc;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_DIR = path.resolve(__dirname, '..', 'assets', 'sprites');

// Strict 32x32 pixel-art grid scaled 16x nearest-neighbor -> 512x512 crisp pixel art!
const GRID = 32;
const SCALE = 16;
const SIZE = GRID * SCALE;

// 42 frames @ 30fps (33ms delay) = 1.4-second seamless smooth loop
const TOTAL_FRAMES = 42;
const DELAY_MS = 33;

type RGBA = [number, number, number, number];

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

class PixelGrid {
  // Pure flat dark background (#0D1117) - zero radial circles, zero borders!
  // Discord natively rounds the outer corners of largeImageKey.
  private readonly bg: RGBA = [13, 17, 23, 255];
  private grid: RGBA[][];

  constructor() {
    this.grid = Array.from({ length: GRID }, () =>
      Array.from({ length: GRID }, () => [...this.bg] as RGBA)
    );
  }

  set(x: number, y: number, color: RGBA, alpha = 1): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= GRID || iy < 0 || iy >= GRID || alpha <= 0) return;
    if (alpha >= 0.99) {
      this.grid[iy][ix] = [color[0], color[1], color[2], 255];
      return;
    }
    const cur = this.grid[iy][ix];
    this.grid[iy][ix] = [
      clampByte(lerp(cur[0], color[0], alpha)),
      clampByte(lerp(cur[1], color[1], alpha)),
      clampByte(lerp(cur[2], color[2], alpha)),
      255,
    ];
  }

  rect(x: number, y: number, w: number, h: number, color: RGBA, alpha = 1): void {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        this.set(x + dx, y + dy, color, alpha);
      }
    }
  }

  drawPattern(
    ox: number,
    oy: number,
    rows: string[],
    palette: Record<string, RGBA>,
    alpha = 1
  ): void {
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        const ch = rows[y][x];
        if (ch !== '.' && palette[ch]) {
          this.set(ox + x, oy + y, palette[ch], alpha);
        }
      }
    }
  }

  /**
   * Stationary official Gemini CLI pixel `>` arrow (NO bouncing!)
   * with a slow, calm gradient shimmer over the 3-second loop.
   */
  drawGeminiArrow(ox: number, oy: number, dim = false, phase = 0): void {
    const arrow = [
      'XXX.....',
      '.XXX....',
      '..XXX...',
      '...XXX..',
      '....XXX.',
      '.....XXX',
      '....XXX.',
      '...XXX..',
      '..XXX...',
      '.XXX....',
      'XXX.....',
    ];
    for (let y = 0; y < arrow.length; y++) {
      for (let x = 0; x < arrow[y].length; x++) {
        if (arrow[y][x] === 'X') {
          const wave = 0.5 + 0.5 * Math.sin((x / 8 - phase) * Math.PI * 2);
          const v = y / 10;
          let r = 56 + wave * 145 + v * 25;
          let g = 190 - wave * 90 - v * 20;
          let b = 248 - v * 50;
          if (dim) {
            r *= 0.42;
            g *= 0.42;
            b *= 0.52;
          }
          this.set(ox + x + 1, oy + y + 1, [22, 28, 40, 255]);
          this.set(ox + x, oy + y, [clampByte(r), clampByte(g), clampByte(b), 255]);
        }
      }
    }
  }

  // Optional fine-grained pixel-square overlays drawn in 512x512 space for silky 1px motion without 16px grid-snapping jumps
  private fineRects: Array<{ x: number; y: number; w: number; h: number; color: RGBA; alpha: number }> = [];

  /** Draws a crisp square block at exact 512x512 coordinates so motion is 1px-smooth instead of 16px-jumpy. */
  fineBlock(px: number, py: number, w: number, h: number, color: RGBA, alpha = 1): void {
    this.fineRects.push({ x: Math.round(px), y: Math.round(py), w: Math.round(w), h: Math.round(h), color, alpha });
  }

  /** Draws a pixel-art sprite pattern with crisp SCALE x SCALE square blocks at smooth 1px coordinates. */
  finePattern(
    px: number,
    py: number,
    rows: string[],
    palette: Record<string, RGBA>,
    alpha = 1
  ): void {
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        const ch = rows[y][x];
        if (ch !== '.' && palette[ch]) {
          this.fineBlock(px + x * SCALE, py + y * SCALE, SCALE, SCALE, palette[ch], alpha);
        }
      }
    }
  }

  toScaledRgba(): Uint8Array {
    const buf = new Uint8Array(SIZE * SIZE * 4);
    for (let gy = 0; gy < GRID; gy++) {
      for (let gx = 0; gx < GRID; gx++) {
        const [r, g, b, a] = this.grid[gy][gx];
        for (let sy = 0; sy < SCALE; sy++) {
          const py = gy * SCALE + sy;
          for (let sx = 0; sx < SCALE; sx++) {
            const px = gx * SCALE + sx;
            const idx = (py * SIZE + px) << 2;
            buf[idx] = r;
            buf[idx + 1] = g;
            buf[idx + 2] = b;
            buf[idx + 3] = a;
          }
        }
      }
    }

    for (const r of this.fineRects) {
      if (r.alpha <= 0) continue;
      const x0 = Math.max(0, r.x);
      const y0 = Math.max(0, r.y);
      const x1 = Math.min(SIZE, r.x + r.w);
      const y1 = Math.min(SIZE, r.y + r.h);
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          const idx = (py * SIZE + px) << 2;
          buf[idx] = clampByte(lerp(buf[idx], r.color[0], r.alpha));
          buf[idx + 1] = clampByte(lerp(buf[idx + 1], r.color[1], r.alpha));
          buf[idx + 2] = clampByte(lerp(buf[idx + 2], r.color[2], r.alpha));
          buf[idx + 3] = 255;
        }
      }
    }

    return buf;
  }
}

function encodePixelGif(buildFrame: (t: number, frameIdx: number) => PixelGrid): Buffer {
  const gif = GIFEncoder();
  for (let i = 0; i < TOTAL_FRAMES; i++) {
    const t = i / TOTAL_FRAMES; // 0..1 over 3.0 seconds
    const rgba = buildFrame(t, i).toScaledRgba();
    const palette = quantize(rgba, 64);
    const index = applyPalette(rgba, palette);
    gif.writeFrame(index, SIZE, SIZE, { palette, delay: DELAY_MS });
  }
  gif.finish();
  return Buffer.from(gif.bytes());
}

const C = {
  cyan: [56, 189, 248, 255] as RGBA,
  violet: [167, 139, 250, 255] as RGBA,
  pink: [236, 72, 153, 255] as RGBA,
  emerald: [52, 211, 153, 255] as RGBA,
  amber: [251, 191, 36, 255] as RGBA,
  slate: [100, 116, 139, 255] as RGBA,
  white: [226, 232, 240, 255] as RGBA,
  beeYellow: [250, 204, 21, 255] as RGBA,
  beeStripe: [30, 41, 59, 255] as RGBA,
  wing: [224, 242, 254, 255] as RGBA,
};

function generateAll(): void {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  // Remove deprecated badge files if present
  for (const old of ['antigravity_badge.gif', 'gemini_cli_badge.gif']) {
    const p = path.join(OUT_DIR, old);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  const specs: Record<string, (t: number, f: number) => PixelGrid> = {
    // 1. gemini_idle: Stationary > arrow + calm slow-blinking pixel cursor
    gemini_idle: (t) => {
      const g = new PixelGrid();
      g.drawGeminiArrow(8, 10, false, t);
      const cursorAlpha = 0.15 + 0.85 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2));
      g.rect(18, 19, 6, 2, C.cyan, cursorAlpha);
      return g;
    },

    // 2. gemini_coding: Stationary > arrow + pixel { } brackets + slow pixel typing
    gemini_coding: (t) => {
      const g = new PixelGrid();
      g.drawGeminiArrow(4, 10, false, t);
      const brackets = [
        '.XX.....XX.',
        'X.........X',
        'X.........X',
        '.X.......X.',
        '..X.....X..',
        '.X.......X.',
        'X.........X',
        'X.........X',
        '.XX.....XX.',
      ];
      g.drawPattern(16, 11, brackets, { X: C.emerald });
      const w1 = Math.floor(Math.min(1, t * 3) * 5);
      const w2 = Math.floor(Math.max(0, Math.min(1, (t - 0.33) * 3)) * 4);
      const w3 = Math.floor(Math.max(0, Math.min(1, (t - 0.66) * 3)) * 5);
      if (w1 > 0) g.rect(19, 13, w1, 1, C.cyan);
      if (w2 > 0) g.rect(19, 15, w2, 1, C.amber);
      if (w3 > 0) g.rect(19, 17, w3, 1, C.pink);
      return g;
    },

    // 3. gemini_thinking: Stationary > arrow + 3 crisp pixel squares gliding & pulsing smoothly (zero 16px jumps!)
    gemini_thinking: (t) => {
      const g = new PixelGrid();
      g.drawGeminiArrow(11, 7, false, t);
      const colors = [C.cyan, C.violet, C.pink];
      for (let i = 0; i < 3; i++) {
        const wave = Math.sin(t * Math.PI * 2 - i * 1.05);
        const dy = wave * 16; // Smooth 1px-precision sine wave in 512x512 space
        const alpha = 0.35 + 0.65 * (0.5 + 0.5 * wave); // Smooth idle-style fade pulse
        g.fineBlock((9 + i * 6) * SCALE, 22 * SCALE - dy, 2 * SCALE, 2 * SCALE, colors[i], alpha);
      }
      return g;
    },

    // 4. gemini_terminal: Stationary > arrow + crisp pixel-art rotating gear (command execution!)
    gemini_terminal: (t, f) => {
      const g = new PixelGrid();
      g.drawGeminiArrow(5, 10, false, t);
      const gear0 = [
        '...XX...',
        '.X.XX.X.',
        '..XXXX..',
        'XXXXXXXX',
        'XX....XX',
        'XXXXXXXX',
        '..XXXX..',
        '.X.XX.X.',
        '...XX...',
      ];
      const gear1 = [
        '..X..X..',
        '.XXXXXX.',
        'XXXXXXXX',
        '.XX..XX.',
        '.XX..XX.',
        'XXXXXXXX',
        '.XXXXXX.',
        '..X..X..',
        '........',
      ];
      const gear = Math.floor(f / 6) % 2 === 0 ? gear0 : gear1;
      g.drawPattern(18, 11, gear, { X: C.emerald });
      return g;
    },

    // 5. gemini_searching: Stationary > arrow + pixel magnifying glass gliding smoothly
    gemini_searching: (t) => {
      const g = new PixelGrid();
      g.drawGeminiArrow(5, 10, false, t);
      const glass = [
        '.XXXX.',
        'X....X',
        'X....X',
        'X....X',
        '.XXXX.',
        '....XX',
        '.....XX',
      ];
      const dx = Math.cos(t * Math.PI * 2) * 28;
      const dy = Math.sin(t * Math.PI * 2) * 28;
      g.finePattern(19 * SCALE + dx, 12 * SCALE + dy, glass, { X: C.amber });
      return g;
    },

    // 6. gemini_planning: Stationary > arrow + borderless pixel notes being jotted down (no box, no circles!)
    gemini_planning: (t) => {
      const g = new PixelGrid();
      g.drawGeminiArrow(4, 10, false, t);

      // 3 borderless note lines with tiny pixel bullet ticks, written sequentially over 3s
      const l1 = Math.floor(Math.min(1, t * 3) * 7);
      const l2 = Math.floor(Math.max(0, Math.min(1, (t - 0.33) * 3)) * 6);
      const l3 = Math.floor(Math.max(0, Math.min(1, (t - 0.66) * 3)) * 7);

      // Bullet 1 + note line 1
      g.set(16, 11, C.emerald);
      if (l1 > 0) g.rect(18, 11, l1, 1, C.white);

      // Bullet 2 + note line 2
      if (t >= 0.33) g.set(16, 15, C.emerald);
      if (l2 > 0) g.rect(18, 15, l2, 1, C.white);

      // Bullet 3 + note line 3
      if (t >= 0.66) g.set(16, 19, C.cyan);
      if (l3 > 0) g.rect(18, 19, l3, 1, C.white);

      // Tiny pixel pencil nib right at the active writing tip
      const nibX = t < 0.33 ? 18 + l1 : t < 0.66 ? 18 + l2 : 18 + l3;
      const nibY = t < 0.33 ? 10 : t < 0.66 ? 14 : 18;
      g.set(nibX, nibY, C.amber);
      g.set(nibX + 1, nibY - 1, C.amber);
      return g;
    },

    // 7. gemini_swarm: Stationary > arrow + 3 pixel bees gliding smoothly
    gemini_swarm: (t, f) => {
      const g = new PixelGrid();
      g.drawGeminiArrow(9, 11, false, t);
      const beeUp = ['..WW..', '.YYYY.', 'YBYBYB', '.YYYY.'];
      const beeDown = ['......', 'WYYYYW', 'YBYBYB', '.YYYY.'];
      const beePal = { W: C.wing, Y: C.beeYellow, B: C.beeStripe };
      const sprite = Math.floor(f / 4) % 2 === 0 ? beeUp : beeDown;

      const b1x = 20 * SCALE + Math.cos(t * Math.PI * 2) * 26;
      const b1y = 5 * SCALE + Math.sin(t * Math.PI * 2) * 16;
      const b2x = 3 * SCALE + Math.sin(t * Math.PI * 2) * 26;
      const b2y = 23 * SCALE + Math.cos(t * Math.PI * 2) * 16;
      const b3x = 21 * SCALE + Math.sin(t * Math.PI * 2 + 2.1) * 24;
      const b3y = 22 * SCALE + Math.cos(t * Math.PI * 2 + 2.1) * 16;

      g.finePattern(b1x, b1y, sprite, beePal);
      g.finePattern(b2x, b2y, sprite, beePal);
      g.finePattern(b3x, b3y, sprite, beePal);
      return g;
    },

    // 8. gemini_sleeping: Stationary dimmed > arrow + max 3 slow pixel Z's appearing calmly
    gemini_sleeping: (t) => {
      const g = new PixelGrid();
      g.drawGeminiArrow(6, 13, true, 0);

      const smallZ = ['XXX', '.X.', 'XXX'];
      const bigZ = ['XXXX', '..X.', '.X..', 'XXXX'];

      // Z #1 (bottom-left): fades in slowly and holds
      if (t >= 0.08) {
        const a1 = t < 0.25 ? (t - 0.08) / 0.17 : t > 0.88 ? (1 - t) / 0.12 : 1;
        g.drawPattern(16, 13, smallZ, { X: C.violet }, a1);
      }
      // Z #2 (middle): appears after 0.35 of the 3s cycle
      if (t >= 0.35) {
        const a2 = t < 0.52 ? (t - 0.35) / 0.17 : t > 0.9 ? (1 - t) / 0.1 : 1;
        g.drawPattern(20, 9, smallZ, { X: C.violet }, a2);
      }
      // Z #3 (top-right): appears after 0.62 of the 3s cycle (max 3 Z's total!)
      if (t >= 0.62) {
        const a3 = t < 0.78 ? (t - 0.62) / 0.16 : t > 0.92 ? (1 - t) / 0.08 : 1;
        g.drawPattern(24, 4, bigZ, { X: C.cyan }, a3);
      }
      return g;
    },
  };

  const names = Object.keys(specs);
  for (const name of names) {
    const gifBuffer = encodePixelGif(specs[name]);
    const outPath = path.join(OUT_DIR, `${name}.gif`);
    fs.writeFileSync(outPath, gifBuffer);
    console.log(
      `Generated ${name}.gif (512x512 crisp pixel art, ${TOTAL_FRAMES} frames @ 30fps / 3.0s loop, ${(gifBuffer.length / 1024).toFixed(1)} KB)`
    );
  }

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Antigravity 30fps Pixel-Art Sprites</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #090d14; color: #e2e8f0; padding: 2rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 1.25rem; }
    .card { background: #131b2e; border-radius: 16px; padding: 1.25rem; text-align: center; }
    img { width: 128px; height: 128px; border-radius: 16px; image-rendering: pixelated; }
    code { display: block; margin-top: 0.75rem; color: #38bdf8; font-size: 0.9rem; }
  </style>
</head>
<body>
  <h1>Antigravity 30fps Pixel-Art Sprites (3.0s Calm Loop)</h1>
  <div class="grid">
    ${names.map((n) => `<div class="card"><img src="./${n}.gif" alt="${n}" /><code>${n}</code></div>`).join('\n    ')}
  </div>
</body>
</html>`;
  fs.writeFileSync(path.join(OUT_DIR, 'preview.html'), html, 'utf8');
}

generateAll();
