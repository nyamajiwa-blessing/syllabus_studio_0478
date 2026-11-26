/**
 * Run-length encoding (syllabus 1.3.4, lossless). Each run is stored as a
 * count and a value; a count fits in one byte, so runs longer than 255 are split.
 */
export interface Run<T> {
  count: number;
  value: T;
}

export const MAX_RUN = 255;

export function encodeRuns<T>(values: readonly T[]): Run<T>[] {
  const runs: Run<T>[] = [];
  for (const v of values) {
    const last = runs.at(-1);
    if (last && last.value === v && last.count < MAX_RUN) last.count++;
    else runs.push({ count: 1, value: v });
  }
  return runs;
}

export function decodeRuns<T>(runs: readonly Run<T>[]): T[] {
  return runs.flatMap((r) => Array<T>(r.count).fill(r.value));
}

/** "AAAABBBC" → "4A3B1C". */
export function encodeText(text: string): string {
  return encodeRuns([...text])
    .map((r) => `${r.count}${r.value}`)
    .join('');
}

/** "4A3B1C" → "AAAABBBC". Null if it isn't count-then-character pairs. */
export function decodeText(encoded: string): string | null {
  const pairs = [...encoded.matchAll(/(\d+)(\D)/g)];
  if (pairs.map((m) => m[0]).join('') !== encoded) return null;
  return pairs.map((m) => (m[2] as string).repeat(Number(m[1]))).join('');
}

export interface RleSizes {
  /** Size before compression, in bytes. */
  original: number;
  /** Size after: two bytes (count and value) per run. */
  encoded: number;
  runs: number;
  /** True when RLE made the data bigger. */
  larger: boolean;
}

/** Sizes in bytes, assuming one byte per character (or per pixel) and two bytes per run. */
export function rleSizes(length: number, runs: number): RleSizes {
  return { original: length, encoded: runs * 2, runs, larger: runs * 2 > length };
}
