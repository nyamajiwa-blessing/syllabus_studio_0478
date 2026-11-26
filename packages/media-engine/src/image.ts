/**
 * Image representation (syllabus 1.2.3): pixels, resolution and colour depth.
 * Colours are packed 0xRRGGBB numbers.
 */
import { createRng } from '@ss/question-engine';
import { convertBits, fmt, type SizeUnit } from './units';
import type { SizeWorking } from './sound';

export interface Bitmap {
  width: number;
  height: number;
  pixels: number[];
}

export const COLOUR_DEPTHS = [1, 2, 4, 8, 16, 24] as const;
export type ColourDepth = (typeof COLOUR_DEPTHS)[number];

export const rgb = (r: number, g: number, b: number): number => ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);
export const channels = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
export const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

/** Number of different colours a colour depth can store: 2ⁿ. */
export function colourCount(depth: number): number {
  return 2 ** depth;
}

const SIXTEEN = [0x000000, 0x0000aa, 0x00aa00, 0x00aaaa, 0xaa0000, 0xaa00aa, 0xaa5500, 0xaaaaaa, 0x555555, 0x5555ff, 0x55ff55, 0x55ffff, 0xff5555, 0xff55ff, 0xffff55, 0xffffff];

/** Bits for red, green and blue at the colour depths that split them by channel. */
const CHANNEL_BITS: Partial<Record<ColourDepth, [number, number, number]>> = { 8: [3, 3, 2], 16: [5, 6, 5], 24: [8, 8, 8] };

/** How the colours are chosen at each depth. */
export const DEPTH_DETAIL: Record<ColourDepth, string> = {
  1: 'Black and white.',
  2: 'Here, four shades of grey.',
  4: 'A fixed palette of 16 colours.',
  8: '3 bits for red, 3 for green and 2 for blue.',
  16: '5 bits for red, 6 for green and 5 for blue.',
  24: '8 bits each for red, green and blue.',
};

export function describeDepth(depth: ColourDepth): string {
  switch (depth) {
    case 1:
      return '1 bit per pixel: 2 colours, black and white.';
    case 2:
      return '2 bits per pixel: 4 colours, here four shades of grey.';
    case 4:
      return '4 bits per pixel: 16 colours.';
    case 8:
      return '8 bits per pixel: 256 colours (3 bits for red, 3 for green, 2 for blue).';
    case 16:
      return '16 bits per pixel: 65,536 colours (5 bits for red, 6 for green, 5 for blue).';
    case 24:
      return '24 bits per pixel: 16,777,216 colours (8 bits each for red, green and blue).';
  }
}

function levelRound(c: number, bits: number): number {
  const top = 2 ** bits - 1;
  return Math.round((Math.round((c / 255) * top) * 255) / top);
}

/** The palette for depths up to 8 bits (2, 4, 16 or 256 colours). */
export function palette(depth: ColourDepth): number[] {
  if (depth === 1) return [0x000000, 0xffffff];
  if (depth === 2) return [0x000000, 0x555555, 0xaaaaaa, 0xffffff];
  if (depth === 4) return [...SIXTEEN];
  if (depth === 8) {
    const out: number[] = [];
    for (let r = 0; r < 8; r++) for (let g = 0; g < 8; g++) for (let b = 0; b < 4; b++) out.push(rgb(Math.round((r * 255) / 7), Math.round((g * 255) / 7), Math.round((b * 255) / 3)));
    return out;
  }
  throw new RangeError(`A ${depth}-bit palette has too many colours to list`);
}

function distance(a: number, b: number): number {
  const [r1, g1, b1] = channels(a);
  const [r2, g2, b2] = channels(b);
  // Weighted for how sensitive eyes are to each channel.
  return 3 * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + 2 * (b1 - b2) ** 2;
}

/** The nearest colour that can be stored at a colour depth. */
export function nearestColour(c: number, depth: ColourDepth): number {
  const split = CHANNEL_BITS[depth];
  if (split) {
    const [r, g, b] = channels(c);
    return rgb(levelRound(r, split[0]), levelRound(g, split[1]), levelRound(b, split[2]));
  }
  let best = 0;
  let bestD = Infinity;
  for (const p of palette(depth)) {
    const d = distance(c, p);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function reduceDepth(img: Bitmap, depth: ColourDepth): Bitmap {
  const cache = new Map<number, number>();
  return {
    ...img,
    pixels: img.pixels.map((c) => {
      let n = cache.get(c);
      if (n === undefined) {
        n = nearestColour(c, depth);
        cache.set(c, n);
      }
      return n;
    }),
  };
}

/** Lower the resolution by averaging blocks of pixels. */
export function downsample(img: Bitmap, width: number, height: number): Bitmap {
  const pixels: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor((x * img.width) / width);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * img.width) / width));
      const y0 = Math.floor((y * img.height) / height);
      const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * img.height) / height));
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const [cr, cg, cb] = channels(img.pixels[yy * img.width + xx] as number);
          r += cr;
          g += cg;
          b += cb;
          n++;
        }
      }
      pixels.push(rgb(Math.round(r / n), Math.round(g / n), Math.round(b / n)));
    }
  }
  return { width, height, pixels };
}

/** Make an image bigger by repeating pixels (no new detail appears). */
export function upscale(img: Bitmap, width: number, height: number): Bitmap {
  const pixels: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) pixels.push(img.pixels[Math.floor((y * img.height) / height) * img.width + Math.floor((x * img.width) / width)] as number);
  }
  return { width, height, pixels };
}

/** Image file size = width × height × colour depth (bits). */
export function imageFileSize(width: number, height: number, depth: number, to: SizeUnit): SizeWorking {
  const total = width * height * depth;
  return {
    bits: total,
    multiply: `width × height × colour depth = ${fmt(width)} × ${fmt(height)} × ${depth} = ${fmt(total)} bits`,
    conversion: convertBits(total, to),
  };
}

// ---- generated "photos" ---------------------------------------------------------------------------

export type SceneId = 'sunset' | 'fruit' | 'wheel' | 'glass';

export const SCENES: readonly { id: SceneId; name: string }[] = [
  { id: 'sunset', name: 'Sunset over hills' },
  { id: 'fruit', name: 'Apple on a table' },
  { id: 'wheel', name: 'Colour wheel' },
  { id: 'glass', name: 'Stained glass' },
];

const mix = (a: number, b: number, f: number): number => {
  const [r1, g1, b1] = channels(a);
  const [r2, g2, b2] = channels(b);
  const t = Math.max(0, Math.min(1, f));
  return rgb(Math.round(r1 + (r2 - r1) * t), Math.round(g1 + (g2 - g1) * t), Math.round(b1 + (b2 - b1) * t));
};

function hsv(h: number, s: number, v: number): number {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  const [r, g, b] = [
    [v, t, p],
    [q, v, p],
    [p, v, t],
    [p, q, v],
    [t, p, v],
    [v, p, q],
  ][((i % 6) + 6) % 6] as [number, number, number];
  return rgb(Math.round(r * 255), Math.round(g * 255), Math.round(b * 255));
}

/** A detailed full-colour picture, drawn in code (no image files needed). */
export function scene(id: SceneId, size = 64): Bitmap {
  const pixels: number[] = [];
  const glassPoints = (() => {
    const rng = createRng(17);
    return Array.from({ length: 16 }, () => ({ x: rng.next(), y: rng.next(), c: hsv(rng.next(), 0.75, 0.6 + 0.4 * rng.next()) }));
  })();
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / size;
      const y = (py + 0.5) / size;
      let c: number;
      if (id === 'sunset') {
        const hill = 0.68 + 0.06 * Math.sin(x * 7 + 1) + 0.03 * Math.sin(x * 19);
        const sun = Math.hypot(x - 0.62, y - 0.55);
        if (y > hill) c = mix(0x2f6b2a, 0x123d18, (y - hill) / (1 - hill));
        else if (sun < 0.12) c = mix(0xfff3b0, 0xffb347, sun / 0.12);
        else c = mix(0x1b2a6b, 0xff7e3d, y / hill) ;
        if (y <= hill && sun >= 0.12 && sun < 0.2) c = mix(0xffc070, c, (sun - 0.12) / 0.08);
      } else if (id === 'fruit') {
        const apple = Math.hypot((x - 0.5) / 1.05, y - 0.55);
        const leaf = Math.hypot((x - 0.6) * 1.6, (y - 0.24) * 3.2);
        if (y > 0.82) c = mix(0x9c6b3c, 0x5e3b1c, (y - 0.82) / 0.18 + 0.15 * Math.sin(x * 40));
        else c = mix(0xe9eef5, 0xc6cfdc, y);
        if (apple < 0.27) {
          const shade = Math.hypot(x - 0.42, y - 0.45);
          c = mix(0xff5a4f, 0x7a0c0c, shade / 0.38);
          if (Math.hypot(x - 0.4, y - 0.43) < 0.05) c = mix(0xffffff, c, Math.hypot(x - 0.4, y - 0.43) / 0.05);
        }
        if (leaf < 0.1) c = mix(0x6fcf4a, 0x2c7a1f, leaf / 0.1);
        if (Math.abs(x - 0.5) < 0.012 && y > 0.2 && y < 0.31) c = 0x4a2e14;
      } else if (id === 'wheel') {
        const dx = x - 0.5;
        const dy = y - 0.5;
        const r = Math.hypot(dx, dy) / 0.46;
        c = r > 1 ? 0xffffff : hsv((Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1, r, 1);
      } else {
        const d = glassPoints.map((p) => ({ p, d: Math.hypot(p.x - x, p.y - y) })).sort((a, b) => a.d - b.d);
        const [first, second] = d as unknown as [{ p: { c: number }; d: number }, { d: number }];
        c = second.d - first.d < 0.018 ? 0x1c1c1c : mix(first.p.c, 0xffffff, 0.25 - first.d);
      }
      pixels.push(c);
    }
  }
  return { width: size, height: size, pixels };
}

/** How many distinct colours an image uses. */
export function distinctColours(img: Bitmap): number {
  return new Set(img.pixels).size;
}
