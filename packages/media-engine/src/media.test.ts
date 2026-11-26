import type { Difficulty } from '@ss/question-engine';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  colourCount,
  COLOUR_DEPTHS,
  convertBits,
  decodeRuns,
  decodeText,
  distinctColours,
  downsample,
  encodeRuns,
  encodeText,
  imageFileSize,
  levelValue,
  MEDIA_GENERATORS,
  nearestColour,
  palette,
  parseNumber,
  quantiseLevel,
  readableSize,
  reduceDepth,
  rleSizes,
  sameNumber,
  sampleAndHold,
  sampleSound,
  scene,
  SCENES,
  SOUND_SOURCES,
  soundFileSize,
  upscale,
} from './index';

describe('units', () => {
  it('converts with 1024-based working', () => {
    const c = convertBits(7_056_000, 'KiB');
    expect(c.value).toBeCloseTo(861.328125);
    expect(c.steps).toEqual(['7,056,000 bits ÷ 8 = 882,000 bytes', '882,000 bytes ÷ 1,024 = 861.33 KiB']);
    expect(convertBits(8 * 1024 ** 3, 'GiB').value).toBe(1);
    expect(readableSize(8 * 1024 * 1536)).toBe('1.5 MiB');
  });

  it('reads learners’ numbers and accepts correct rounding', () => {
    expect(parseNumber('1,024')).toBe(1024);
    expect(parseNumber('12 000')).toBe(12000);
    expect(parseNumber('abc')).toBeNull();
    expect(sameNumber('861.33', 861.328125)).toBe(true);
    expect(sameNumber('861.3', 861.328125)).toBe(true);
    expect(sameNumber('861', 861.328125)).toBe(false);
    expect(sameNumber('861.32', 861.328125)).toBe(false);
    expect(sameNumber('2.5', 2.5)).toBe(true);
  });
});

describe('sound', () => {
  it('quantises to 2ⁿ levels covering -1 to 1', () => {
    expect(quantiseLevel(-1, 3)).toBe(0);
    expect(quantiseLevel(1, 3)).toBe(7);
    expect(levelValue(0, 1)).toBe(-1);
    expect(levelValue(1, 1)).toBe(1);
  });

  it('quantisation error shrinks as the resolution grows (property)', () => {
    fc.assert(
      fc.property(fc.double({ min: -1, max: 1, noNaN: true }), fc.integer({ min: 1, max: 15 }), (x, bits) => {
        const err = (b: number) => Math.abs(levelValue(quantiseLevel(x, b), b) - x);
        expect(err(bits)).toBeLessThanOrEqual(1 / (2 ** bits - 1) + 1e-12);
        expect(err(bits + 1)).toBeLessThanOrEqual(1 / (2 ** (bits + 1) - 1) + 1e-12);
      }),
    );
  });

  it('takes rate × duration samples and holds each one', () => {
    const s = SOUND_SOURCES[0];
    if (!s) throw new Error('no sources');
    expect(sampleSound(s.at, 8000, 8, 0.01)).toHaveLength(81);
    const out = sampleAndHold(s.at, 1000, 8, 0.01, 48000);
    expect(out).toHaveLength(480);
    expect(new Set(out.slice(0, 48)).size).toBe(1);
    expect(new Set(out).size).toBeLessThanOrEqual(10);
  });

  it('works out file sizes with the syllabus formula', () => {
    const w = soundFileSize(44100, 16, 10, 'MiB');
    expect(w.bits).toBe(7_056_000);
    expect(w.multiply).toBe('sample rate × sample resolution × length = 44,100 × 16 × 10 = 7,056,000 bits');
    expect(w.conversion.steps).toHaveLength(3);
  });
});

describe('images', () => {
  it('has 2ⁿ colours in each palette', () => {
    for (const d of [1, 2, 4, 8] as const) expect(new Set(palette(d)).size).toBe(colourCount(d));
  });

  it('never uses more colours than the depth allows (property)', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 0xffffff }), { minLength: 1, maxLength: 300 }), fc.constantFrom(...COLOUR_DEPTHS), (pixels, depth) => {
        const reduced = reduceDepth({ width: pixels.length, height: 1, pixels }, depth);
        expect(distinctColours(reduced)).toBeLessThanOrEqual(colourCount(depth));
        for (const c of reduced.pixels) expect(nearestColour(c, depth)).toBe(c);
      }),
    );
  });

  it('keeps 24-bit colours unchanged, and lowering resolution then scaling up loses detail', () => {
    const img = scene('glass', 64);
    expect(reduceDepth(img, 24).pixels).toEqual(img.pixels);
    const small = downsample(img, 16, 16);
    expect(small.pixels).toHaveLength(256);
    const back = upscale(small, 64, 64);
    expect(back.pixels).toHaveLength(64 * 64);
    expect(back.pixels).not.toEqual(img.pixels);
  });

  it('draws every scene with plenty of colours', () => {
    for (const s of SCENES) expect(distinctColours(scene(s.id, 64))).toBeGreaterThan(200);
  });

  it('works out image file sizes', () => {
    const w = imageFileSize(1920, 1080, 24, 'MiB');
    expect(w.bits).toBe(49_766_400);
    expect(w.conversion.value).toBeCloseTo(5.9326, 3);
  });
});

describe('run-length encoding', () => {
  it('encodes and decodes text', () => {
    expect(encodeText('AAAABBBCCD')).toBe('4A3B2C1D');
    expect(decodeText('4A3B2C1D')).toBe('AAAABBBCCD');
    expect(decodeText('4AB')).toBeNull();
  });

  it('round-trips any data, and splits runs over 255 (property)', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(0, 1, 2), { maxLength: 800 }), (values) => {
        const runs = encodeRuns(values);
        expect(decodeRuns(runs)).toEqual(values);
        for (const r of runs) expect(r.count).toBeLessThanOrEqual(255);
      }),
    );
  });

  it('shows when RLE makes data larger', () => {
    expect(rleSizes(10, 4).larger).toBe(false);
    expect(rleSizes(6, encodeRuns([...'ABCDEF']).length).larger).toBe(true);
  });
});

describe('generators', () => {
  /** A full-marks response from the mark scheme (numbers without their units). */
  const fullMarks = (scheme: { id: string; description: string }[]) => Object.fromEntries(scheme.map((m) => [m.id, m.description.replace(/ (bits|bytes|byte|KiB|MiB|GiB)$/, '')]));

  it('generate markable questions at every difficulty, and model answers score full marks', () => {
    for (const g of MEDIA_GENERATORS) {
      for (const d of [1, 2, 3] as Difficulty[]) {
        for (let seed = 1; seed <= 30; seed++) {
          const q = g.generate(seed, d);
          expect(q.syllabusRef).toMatch(/^1\.[23]\.\d$/);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const r = (g as any).mark(fullMarks(q.markScheme), q.expected);
          expect(r.score, `${g.id} seed ${seed} d${d}: ${JSON.stringify(q.markScheme)}`).toBe(r.maxScore);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          expect((g as any).mark({}, q.expected).score).toBe(0);
        }
      }
    }
  });

  it('is reproducible from the seed', () => {
    for (const g of MEDIA_GENERATORS) expect(g.generate(4271, 2)).toEqual(g.generate(4271, 2));
  });

  it('gives the conversion mark on follow-through from a wrong number of bits', () => {
    const g = MEDIA_GENERATORS.find((x) => x.id === 'media.sound-size');
    if (!g) throw new Error('missing');
    const q = g.generate(5, 2);
    const e = q.expected as unknown as { bits: number; unit: 'KiB' | 'MiB' };
    const wrongBits = e.bits * 2;
    const theirs = wrongBits / (e.unit === 'KiB' ? 8192 : 8 * 1024 * 1024);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r = (g as any).mark({ bits: String(wrongBits), size: theirs.toFixed(2) }, q.expected);
    expect(r.score).toBe(1);
    expect(r.perPartFeedback[1].message).toContain('follow-through');
  });

  it('mostly asks for answers with at most 2 decimal places', () => {
    const g = MEDIA_GENERATORS.find((x) => x.id === 'media.image-size');
    if (!g) throw new Error('missing');
    let exact = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const e = g.generate(seed, 2).expected as unknown as { value: number };
      if (Math.abs(e.value * 100 - Math.round(e.value * 100)) < 1e-9) exact++;
    }
    expect(exact).toBeGreaterThan(40);
  });
});
