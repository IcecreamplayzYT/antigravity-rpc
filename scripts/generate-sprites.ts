import fs from 'node:fs';
import path from 'node:path';
import gifenc from 'gifenc';
import { fileURLToPath } from 'node:url';

const { GIFEncoder, quantize, applyPalette } = gifenc;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_DIR = path.resolve(__dirname, '..', 'assets', 'sprites');

const SIZE = 512;
const TOTAL_FRAMES = 30; // True 30 frames per 1-second seamless loop
const DELAY_MS = 33; // ~30fps

type RGBA = [number, number, number, number];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

/** Signed distance to a rounded rectangle centered at (SIZE/2, SIZE/2). */
function sdRoundedBox(px: number, py: number, halfW: number, halfH: number, r: number): number {
  const dx = Math.abs(px - SIZE / 2) - (halfW - r);
  const dy = Math.abs(py - SIZE / 2) - (halfH - r);
  const outDist = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inDist = Math.min(Math.max(dx, dy), 0);
  return outDist + inDist - r;
}

class SmoothCanvas {
  readonly data = new Uint8Array(SIZE * SIZE * 4);

  /** Renders a smooth anti-aliased rounded card matching Discord's corner radius. */
  drawRoundedCard(borderColor: RGBA, glowStrength = 1): void {
    const cornerRadius = 72; // Matches Discord's rounded-square Rich Presence crop
    const halfBox = SIZE / 2 - 4;

    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const d = sdRoundedBox(x + 0.5, y + 0.5, halfBox, halfBox, cornerRadius);
        const idx = (y * SIZE + x) << 2;

        if (d > 1.5) {
          // Outer background matching Discord dark surface so corners blend seamlessly
          this.data[idx] = 11;
          this.data[idx + 1] = 15;
          this.data[idx + 2] = 25;
          this.data[idx + 3] = 255;
          continue;
        }

        // Subtle radial gradient inside card
        const nx = (x - SIZE / 2) / (SIZE / 2);
        const ny = (y - SIZE / 2) / (SIZE / 2);
        const radial = Math.max(0, 1 - Math.hypot(nx, ny) * 0.65);
        let r = 12 + radial * 10;
        let g = 17 + radial * 12;
        let b = 30 + radial * 18;

        // Smooth anti-aliased inner accent border (4px thick)
        if (d >= -5.5 && d <= 1.0) {
          const borderAlpha = Math.max(0, Math.min(1, 1 - Math.abs(d + 2.2) / 3.2)) * glowStrength;
          r = lerp(r, borderColor[0], borderAlpha);
          g = lerp(g, borderColor[1], borderAlpha);
          b = lerp(b, borderColor[2], borderAlpha);
        }

        this.data[idx] = clampByte(r);
        this.data[idx + 1] = clampByte(g);
        this.data[idx + 2] = clampByte(b);
        this.data[idx + 3] = 255;
      }
    }
  }

  fillSolid(color: RGBA): void {
    for (let i = 0; i < SIZE * SIZE; i++) {
      const idx = i << 2;
      this.data[idx] = color[0];
      this.data[idx + 1] = color[1];
      this.data[idx + 2] = color[2];
      this.data[idx + 3] = color[3];
    }
  }

  blendPixel(x: number, y: number, color: RGBA, alphaScale = 1): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= SIZE || iy < 0 || iy >= SIZE) return;
    const a = (color[3] / 255) * alphaScale;
    if (a <= 0) return;
    const idx = (iy * SIZE + ix) << 2;
    this.data[idx] = clampByte(lerp(this.data[idx], color[0], a));
    this.data[idx + 1] = clampByte(lerp(this.data[idx + 1], color[1], a));
    this.data[idx + 2] = clampByte(lerp(this.data[idx + 2], color[2], a));
    this.data[idx + 3] = 255;
  }

  fillRect(x: number, y: number, w: number, h: number, color: RGBA, alphaScale = 1): void {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(SIZE, Math.round(x + w));
    const y1 = Math.min(SIZE, Math.round(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.blendPixel(px, py, color, alphaScale);
      }
    }
  }

  fillCircle(cx: number, cy: number, radius: number, color: RGBA, alphaScale = 1): void {
    const x0 = Math.max(0, Math.floor(cx - radius - 1));
    const y0 = Math.max(0, Math.floor(cy - radius - 1));
    const x1 = Math.min(SIZE - 1, Math.ceil(cx + radius + 1));
    const y1 = Math.min(SIZE - 1, Math.ceil(cy + radius + 1));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dist = Math.hypot(px + 0.5 - cx, py + 0.5 - cy) - radius;
        if (dist <= 0.8) {
          const aa = Math.max(0, Math.min(1, 0.8 - dist));
          this.blendPixel(px, py, color, alphaScale * aa);
        }
      }
    }
  }

  drawPixelArt(
    ox: number,
    oy: number,
    scale: number,
    rows: string[],
    palette: Record<string, RGBA>,
    alphaScale = 1
  ): void {
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        const ch = rows[y][x];
        if (ch !== '.' && palette[ch]) {
          this.fillRect(ox + x * scale, oy + y * scale, scale, scale, palette[ch], alphaScale);
        }
      }
    }
  }

  /** Draws the official Gemini CLI pixel `>` arrow with smooth animated gradient wave. */
  drawGeminiArrow(ox: number, oy: number, scale: number, dim = false, phase = 0): void {
    const arrow = [
      'XXX........',
      '.XXX.......',
      '..XXX......',
      '...XXX.....',
      '....XXX....',
      '.....XXX...',
      '....XXX....',
      '...XXX.....',
      '..XXX......',
      '.XXX.......',
      'XXX........',
    ];
    for (let y = 0; y < arrow.length; y++) {
      for (let x = 0; x < arrow[y].length; x++) {
        if (arrow[y][x] === 'X') {
          const wave = 0.5 + 0.5 * Math.sin((x / 10 + phase) * Math.PI * 2);
          const v = y / 10;
          let r = 56 + wave * 155 + v * 25;
          let g = 195 - wave * 95 - v * 20;
          let b = 250 - v * 55;
          if (dim) {
            r *= 0.45;
            g *= 0.45;
            b *= 0.55;
          }
          this.fillRect(ox + (x + 0.6) * scale, oy + (y + 0.6) * scale, scale, scale, [18, 24, 42, 255], 0.8);
          this.fillRect(ox + x * scale, oy + y * scale, scale, scale, [clampByte(r), clampByte(g), clampByte(b), 255]);
        }
      }
    }
  }

  /** Draws the Antigravity rainbow pixel `A` Arch with smooth rainbow cycle. */
  drawAntigravityArch(ox: number, oy: number, scale: number, phase = 0): void {
    const arch = [
      '...XXXX...',
      '..XXXXXX..',
      '.XX....XX.',
      '.XX....XX.',
      'XX......XX',
      'XX......XX',
      'XX......XX',
      'XX......XX',
      'XX......XX',
    ];
    for (let y = 0; y < arch.length; y++) {
      for (let x = 0; x < arch[y].length; x++) {
        if (arch[y][x] === 'X') {
          const hue = ((y / arch.length) + phase) % 1;
          const r = 140 + 115 * Math.sin(hue * Math.PI * 2);
          const g = 140 + 115 * Math.sin((hue + 0.33) * Math.PI * 2);
          const b = 155 + 100 * Math.sin((hue + 0.66) * Math.PI * 2);
          this.fillRect(ox + x * scale, oy + y * scale, scale, scale, [clampByte(r), clampByte(g), clampByte(b), 255]);
        }
      }
    }
  }
}

function encode30FpsGif(buildFrame: (t: number, frameIdx: number) => SmoothCanvas): Buffer {
  const gif = GIFEncoder();
  for (let i = 0; i < TOTAL_FRAMES; i++) {
    const t = i / TOTAL_FRAMES;
    const canvas = buildFrame(t, i);
    const palette = quantize(canvas.data, 64);
    const index = applyPalette(canvas.data, palette);
    gif.writeFrame(index, SIZE, SIZE, { palette, delay: DELAY_MS });
  }
  gif.finish();
  return Buffer.from(gif.bytes());
}

const C = {
  blue: [66, 133, 244, 255] as RGBA,
  cyan: [56, 189, 248, 255] as RGBA,
  violet: [167, 139, 250, 255] as RGBA,
  pink: [236, 72, 153, 255] as RGBA,
  emerald: [52, 211, 153, 255] as RGBA,
  amber: [251, 191, 36, 255] as RGBA,
  slate: [100, 116, 139, 255] as RGBA,
  white: [241, 245, 249, 255] as RGBA,
  red: [248, 113, 113, 255] as RGBA,
  beeYellow: [250, 204, 21, 255] as RGBA,
  beeStripe: [30, 41, 59, 255] as RGBA,
  wing: [224, 242, 254, 255] as RGBA,
};

function generateAll(): void {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const specs: Record<string, (t: number, f: number) => SmoothCanvas> = {
    // 1. gemini_idle: Floating > arrow + smoothly pulsing cyan cursor
    gemini_idle: (t) => {
      const c = new SmoothCanvas();
      const pulse = 0.75 + 0.25 * Math.sin(t * Math.PI * 2);
      c.drawRoundedCard(C.blue, pulse);
      const bobY = Math.sin(t * Math.PI * 2) * 10;
      c.drawGeminiArrow(110, 155 + bobY, 18, false, t);
      const cursorAlpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * Math.PI * 4));
      c.fillRect(295, 315 + bobY * 0.4, 96, 28, C.cyan, cursorAlpha);
      return c;
    },

    // 2. gemini_coding: > arrow + { } brackets + smoothly typing lines
    gemini_coding: (t) => {
      const c = new SmoothCanvas();
      c.drawRoundedCard(C.emerald, 0.8 + 0.2 * Math.sin(t * Math.PI * 2));
      c.drawGeminiArrow(68, 165 + Math.sin(t * Math.PI * 2) * 5, 15, false, t);
      const brackets = [
        '.XX....XX.',
        'X........X',
        'X........X',
        '.X......X.',
        '..X....X..',
        '.X......X.',
        'X........X',
        'X........X',
        '.XX....XX.',
      ];
      c.drawPixelArt(268, 175, 16, brackets, { X: C.emerald });
      const p1 = Math.min(1, t * 3);
      const p2 = Math.max(0, Math.min(1, (t - 0.33) * 3));
      const p3 = Math.max(0, Math.min(1, (t - 0.66) * 3));
      c.fillRect(308, 212, 72 * p1, 14, C.cyan);
      c.fillRect(308, 246, 58 * p2, 14, C.amber);
      c.fillRect(308, 280, 72 * p3, 14, C.pink);
      return c;
    },

    // 3. gemini_thinking: > arrow + silky 30fps 3-dot sine wave
    gemini_thinking: (t) => {
      const c = new SmoothCanvas();
      c.drawRoundedCard(C.violet, 0.8 + 0.2 * Math.cos(t * Math.PI * 2));
      c.drawGeminiArrow(165, 120 + Math.sin(t * Math.PI * 2) * 6, 16, false, t);
      const dotColors = [C.cyan, C.violet, C.pink];
      for (let i = 0; i < 3; i++) {
        const dy = Math.sin((t * Math.PI * 2) - i * 1.1) * 18;
        c.fillCircle(176 + i * 80, 368 + dy, 18, dotColors[i]);
      }
      return c;
    },

    // 4. gemini_terminal: Terminal header + > arrow + smooth progress bar & cursor
    gemini_terminal: (t) => {
      const c = new SmoothCanvas();
      c.drawRoundedCard(C.cyan, 0.85 + 0.15 * Math.sin(t * Math.PI * 2));
      c.fillRect(64, 72, 384, 42, [30, 41, 59, 255]);
      c.fillCircle(94, 93, 9, C.red);
      c.fillCircle(124, 93, 9, C.amber);
      c.fillCircle(154, 93, 9, C.emerald);
      c.drawGeminiArrow(96, 170, 15, false, t);
      const cursorAlpha = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(t * Math.PI * 4));
      c.fillRect(285, 296, 82, 26, C.emerald, cursorAlpha);
      // Smooth continuous progress sweep
      const barW = 60 + 280 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 - Math.PI / 2));
      c.fillRect(96, 384, 320, 14, [30, 41, 59, 255]);
      c.fillRect(96, 384, barW, 14, C.cyan);
      return c;
    },

    // 5. gemini_searching: > arrow + magnifying glass smoothly orbiting
    gemini_searching: (t) => {
      const c = new SmoothCanvas();
      c.drawRoundedCard(C.cyan, 0.85);
      c.drawGeminiArrow(76, 165, 16, false, t);
      const glass = [
        '.XXXX.',
        'X....X',
        'X....X',
        'X....X',
        '.XXXX.',
        '....XX',
        '.....XX',
      ];
      const gx = 300 + Math.cos(t * Math.PI * 2) * 26;
      const gy = 215 + Math.sin(t * Math.PI * 2) * 26;
      c.drawPixelArt(gx, gy, 18, glass, { X: C.amber });
      return c;
    },

    // 6. gemini_planning: > arrow + blueprint checklist with smooth scanline
    gemini_planning: (t) => {
      const c = new SmoothCanvas();
      c.drawRoundedCard(C.blue, 0.85);
      c.drawGeminiArrow(68, 160, 15, false, t);
      const checklist = [
        'XXXXXXXX',
        `X.${t > 0.15 ? 'G' : 'D'}.WWWX`,
        'X......X',
        `X.${t > 0.45 ? 'G' : 'D'}.WWWX`,
        'X......X',
        `X.${t > 0.75 ? 'G' : 'C'}.WWWX`,
        'XXXXXXXX',
      ];
      c.drawPixelArt(274, 176, 20, checklist, {
        X: C.cyan,
        G: C.emerald,
        C: C.amber,
        D: C.slate,
        W: C.white,
      });
      const scanY = 196 + ((t * 100) % 100);
      c.fillRect(294, scanY, 120, 4, C.cyan, 0.45);
      return c;
    },

    // 7. gemini_swarm: > arrow + 3 pixel bees smoothly orbiting & flapping
    gemini_swarm: (t, f) => {
      const c = new SmoothCanvas();
      c.drawRoundedCard(C.amber, 0.8 + 0.2 * Math.sin(t * Math.PI * 2));
      c.drawGeminiArrow(145, 170 + Math.sin(t * Math.PI * 2) * 5, 16, false, t);
      const beeUp = ['..WW..', '.YYYY.', 'YBYBYB', '.YYYY.'];
      const beeDown = ['......', 'WYYYYW', 'YBYBYB', '.YYYY.'];
      const beePal = { W: C.wing, Y: C.beeYellow, B: C.beeStripe };
      const sprite = f % 4 < 2 ? beeUp : beeDown;
      const orbits = [
        { cx: 335, cy: 118, rx: 32, ry: 18, phase: 0 },
        { cx: 92, cy: 350, rx: 28, ry: 20, phase: 2.1 },
        { cx: 345, cy: 345, rx: 30, ry: 22, phase: 4.2 },
      ];
      for (const o of orbits) {
        const bx = o.cx + Math.cos(t * Math.PI * 2 + o.phase) * o.rx;
        const by = o.cy + Math.sin(t * Math.PI * 4 + o.phase) * o.ry;
        c.drawPixelArt(bx, by, 14, sprite, beePal);
      }
      return c;
    },

    // 8. gemini_sleeping: Dimmed breathing > arrow + smoothly rising & fading Zzz
    gemini_sleeping: (t) => {
      const c = new SmoothCanvas();
      c.drawRoundedCard(C.slate, 0.65);
      const breathY = Math.sin(t * Math.PI * 2) * 5;
      c.drawGeminiArrow(100, 210 + breathY, 16, true, t);
      const zGlyph = ['XXXX', '..X.', '.X..', 'XXXX'];
      for (let i = 0; i < 3; i++) {
        const lt = (t + i / 3) % 1;
        const zx = 290 + i * 32 + Math.sin(lt * Math.PI * 2) * 8;
        const zy = 210 - lt * 120;
        const alpha = Math.sin(lt * Math.PI);
        c.drawPixelArt(zx, zy, 12, zGlyph, { X: C.violet }, alpha);
      }
      return c;
    },

    // 9. antigravity_badge: Smooth 30fps rainbow Arch
    antigravity_badge: (t) => {
      const c = new SmoothCanvas();
      c.fillSolid([15, 21, 36, 255]);
      c.drawAntigravityArch(136, 148, 24, t);
      return c;
    },

    // 10. gemini_cli_badge: Smooth 30fps Gemini > arrow
    gemini_cli_badge: (t) => {
      const c = new SmoothCanvas();
      c.fillSolid([15, 21, 36, 255]);
      c.drawGeminiArrow(140, 140, 22, false, t);
      return c;
    },
  };

  const names = Object.keys(specs);
  for (const name of names) {
    const gifBuffer = encode30FpsGif(specs[name]);
    const outPath = path.join(OUT_DIR, `${name}.gif`);
    fs.writeFileSync(outPath, gifBuffer);
    console.log(`Generated ${name}.gif (512x512, ${TOTAL_FRAMES} frames @ 30fps, ${(gifBuffer.length / 1024).toFixed(1)} KB)`);
  }

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Antigravity & Gemini CLI 30fps Sprites</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0b0f19; color: #e2e8f0; padding: 2rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 1.25rem; }
    .card { background: #131b2e; border: 1px solid #24324f; border-radius: 16px; padding: 1rem; text-align: center; }
    img { width: 128px; height: 128px; border-radius: 18px; }
    code { display: block; margin-top: 0.75rem; color: #38bdf8; font-size: 0.9rem; }
  </style>
</head>
<body>
  <h1>Antigravity & Gemini CLI 30fps Sprites (512×512 GIF)</h1>
  <div class="grid">
    ${names.map((n) => `<div class="card"><img src="./${n}.gif" alt="${n}" /><code>${n}</code></div>`).join('\n    ')}
  </div>
</body>
</html>`;
  fs.writeFileSync(path.join(OUT_DIR, 'preview.html'), html, 'utf8');
}

generateAll();
