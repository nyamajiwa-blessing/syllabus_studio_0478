/**
 * Sound representation (syllabus 1.2.2): sampling at a sample rate, quantising
 * each sample to a sample resolution, and rebuilding the sound from the samples.
 */
import { convertBits, fmt, type Conversion, type SizeUnit } from './units';

export type SoundSourceId = 'sine' | 'square' | 'rich' | 'chord' | 'melody';

export interface SoundSource {
  id: SoundSourceId;
  name: string;
  description: string;
  /** Amplitude from -1 to 1 at time t (seconds). */
  at(t: number): number;
  /** A window (seconds) that shows a few cycles when drawn. */
  window: number;
}

const TAU = 2 * Math.PI;
const NOTES = [523.25, 587.33, 659.25, 698.46, 783.99, 659.25, 523.25, 783.99];

export const SOUND_SOURCES: readonly SoundSource[] = [
  { id: 'sine', name: 'Sine wave (440 Hz)', description: 'A pure tone: the note A above middle C.', at: (t) => 0.9 * Math.sin(TAU * 440 * t), window: 0.0057 },
  { id: 'square', name: 'Square wave (220 Hz)', description: 'Jumps between two levels: a buzzy sound.', at: (t) => (Math.sin(TAU * 220 * t) >= 0 ? 0.6 : -0.6), window: 0.0114 },
  {
    id: 'rich',
    name: 'Sine with harmonics (220 Hz)',
    description: 'A sine wave with quieter, higher waves added, like a real instrument.',
    at: (t) => 0.55 * Math.sin(TAU * 220 * t) + 0.25 * Math.sin(TAU * 660 * t) + 0.15 * Math.sin(TAU * 1100 * t),
    window: 0.0114,
  },
  {
    id: 'chord',
    name: 'Chord (C major)',
    description: 'Three notes played together.',
    at: (t) => 0.3 * (Math.sin(TAU * 261.63 * t) + Math.sin(TAU * 329.63 * t) + Math.sin(TAU * 392 * t)),
    window: 0.02,
  },
  {
    id: 'melody',
    name: 'Short tune',
    description: 'Eight notes, a quarter of a second each, with a soft start and end to each note.',
    at: (t) => {
      const i = Math.floor(t / 0.25);
      const f = NOTES[i % NOTES.length] as number;
      const local = t - i * 0.25;
      const envelope = Math.min(1, local / 0.02) * Math.min(1, (0.25 - local) / 0.05);
      return 0.7 * envelope * (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t)) / 1.3;
    },
    window: 0.012,
  },
];

export const SAMPLE_RATES = [1000, 2000, 4000, 8000, 11025, 16000, 22050, 32000, 44100] as const;

export function findSource(id: SoundSourceId): SoundSource {
  return SOUND_SOURCES.find((s) => s.id === id) ?? (SOUND_SOURCES[0] as SoundSource);
}

/** Number of levels a sample resolution gives: 2ⁿ. */
export function levels(bits: number): number {
  return 2 ** bits;
}

/** The level (0 to 2ⁿ − 1) nearest to an amplitude from -1 to 1. */
export function quantiseLevel(x: number, bits: number): number {
  const top = levels(bits) - 1;
  return Math.round(((Math.max(-1, Math.min(1, x)) + 1) / 2) * top);
}

/** The amplitude a level stands for. */
export function levelValue(level: number, bits: number): number {
  const top = levels(bits) - 1;
  return (level / top) * 2 - 1;
}

export interface Sample {
  t: number;
  original: number;
  level: number;
  value: number;
}

/** Take samples from `start` for `duration` seconds. */
export function sampleSound(at: (t: number) => number, sampleRate: number, bits: number, duration: number, start = 0): Sample[] {
  const n = Math.floor(duration * sampleRate + 1e-9);
  const out: Sample[] = [];
  for (let i = 0; i <= n; i++) {
    const t = start + i / sampleRate;
    const original = at(t);
    const level = quantiseLevel(original, bits);
    out.push({ t, original, level, value: levelValue(level, bits) });
  }
  return out;
}

/**
 * Rebuild audio at the output device's rate by sample-and-hold: each sample's
 * value is held until the next sample. This is what makes a low sample rate
 * sound rough, and avoids depending on the WebView's support for unusual
 * AudioContext sample rates.
 */
export function sampleAndHold(at: (t: number) => number, sampleRate: number, bits: number, duration: number, outputRate: number): Float32Array {
  const out = new Float32Array(Math.floor(duration * outputRate));
  let lastIndex = -1;
  let held = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / outputRate;
    const index = Math.floor(t * sampleRate + 1e-9);
    if (index !== lastIndex) {
      held = levelValue(quantiseLevel(at(index / sampleRate), bits), bits);
      lastIndex = index;
    }
    out[i] = held;
  }
  return out;
}

/** The original wave at the output rate, for comparison. */
export function render(at: (t: number) => number, duration: number, outputRate: number): Float32Array {
  const out = new Float32Array(Math.floor(duration * outputRate));
  for (let i = 0; i < out.length; i++) out[i] = at(i / outputRate);
  return out;
}

export interface SizeWorking {
  bits: number;
  /** The multiplication, e.g. "44,100 × 16 × 10 = 7,056,000 bits". */
  multiply: string;
  conversion: Conversion;
}

/** Sound file size = sample rate × sample resolution × length in seconds (bits). */
export function soundFileSize(sampleRate: number, bits: number, seconds: number, to: SizeUnit): SizeWorking {
  const total = sampleRate * bits * seconds;
  return {
    bits: total,
    multiply: `sample rate × sample resolution × length = ${fmt(sampleRate)} × ${bits} × ${fmt(seconds)} = ${fmt(total)} bits`,
    conversion: convertBits(total, to),
  };
}
