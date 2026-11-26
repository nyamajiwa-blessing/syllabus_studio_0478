/**
 * A simple model of how cores, cache and clock speed affect performance (syllabus 3.1.3).
 *
 * It is a teaching model, not a benchmark: it shows the direction and rough size
 * of each effect, and why each one has limits.
 */
export interface PerfConfig {
  cores: number;
  clockGHz: number;
  cacheKiB: number;
}

export interface Workload {
  id: string;
  name: string;
  description: string;
  /** Instructions to process, in billions. */
  instructionsBillions: number;
  /** Fraction of the work that can be split across cores (0 to 1). */
  parallel: number;
  /** Data and instructions used often, in KiB. */
  workingSetKiB: number;
}

export const WORKLOADS: readonly Workload[] = [
  { id: 'video', name: 'Exporting a video', description: 'Each frame can be processed separately, so the work splits well across cores.', instructionsBillions: 400, parallel: 0.9, workingSetKiB: 8192 },
  { id: 'spreadsheet', name: 'Recalculating a spreadsheet', description: 'Some formulas depend on others, so only part of the work can run at the same time.', instructionsBillions: 60, parallel: 0.5, workingSetKiB: 2048 },
  { id: 'game', name: 'An older single-threaded game', description: 'Written to run on one core: extra cores sit idle.', instructionsBillions: 90, parallel: 0.05, workingSetKiB: 4096 },
];

export const CORE_OPTIONS = [1, 2, 4, 8] as const;
export const CACHE_OPTIONS_KIB = [256, 512, 1024, 2048, 4096, 8192, 16384] as const;
export const CLOCK_RANGE = { min: 1.0, max: 5.0, step: 0.1 } as const;

export const BASELINE: PerfConfig = { cores: 1, clockGHz: 2.0, cacheKiB: 512 };

/** Fraction of instructions that read or write memory, and the cycles lost when the data isn't in the cache. */
const MEMORY_ACCESS = 0.3;
const MISS_PENALTY_CYCLES = 20;
/** Extra time per extra core, for sharing out and combining the work. */
const CORE_OVERHEAD = 0.03;

export interface Estimate {
  seconds: number;
  /** Fraction of memory accesses found in the cache. */
  hitRate: number;
  /** Clock cycles per instruction, including waiting for RAM. */
  cyclesPerInstruction: number;
  /** How much faster the cores make it than one core with the same cache and clock. */
  coreSpeedup: number;
  /** Heat produced, relative to the baseline CPU. */
  relativeHeat: number;
}

export function hitRate(cacheKiB: number, workingSetKiB: number): number {
  if (cacheKiB >= workingSetKiB) return 0.98;
  const f = (Math.log2(cacheKiB) - Math.log2(64)) / (Math.log2(workingSetKiB) - Math.log2(64));
  return Math.min(0.98, Math.max(0.5, 0.5 + 0.48 * f));
}

function heat(c: PerfConfig): number {
  return c.cores * c.clockGHz ** 2;
}

export function estimate(c: PerfConfig, w: Workload): Estimate {
  const h = hitRate(c.cacheKiB, w.workingSetKiB);
  const cpi = 1 + MEMORY_ACCESS * (1 - h) * MISS_PENALTY_CYCLES;
  const oneCore = (w.instructionsBillions * cpi) / c.clockGHz;
  const split = (1 - w.parallel + w.parallel / c.cores) * (1 + CORE_OVERHEAD * (c.cores - 1));
  return {
    seconds: oneCore * split,
    hitRate: h,
    cyclesPerInstruction: cpi,
    coreSpeedup: 1 / split,
    relativeHeat: heat(c) / heat(BASELINE),
  };
}

/** Notes on the current set-up: what helps, and where each improvement runs out. */
export function performanceNotes(c: PerfConfig, w: Workload): string[] {
  const e = estimate(c, w);
  const notes: string[] = [];
  if (c.cores > 1) {
    notes.push(
      w.parallel < 0.3
        ? `More cores barely help here: this workload can't be split into tasks that run at the same time, so the extra cores are mostly idle (${e.coreSpeedup.toFixed(2)}× from ${c.cores} cores).`
        : `${c.cores} cores make this workload ${e.coreSpeedup.toFixed(1)}× faster, not ${c.cores}×: part of the work has to run in order, and the cores spend time sharing out and combining the work.`,
    );
  }
  notes.push(
    c.cacheKiB >= w.workingSetKiB
      ? `All the data and instructions this workload uses often fit in the cache, so a bigger cache wouldn't help.`
      : `${Math.round((1 - e.hitRate) * 100)}% of memory accesses miss the cache and have to wait for the slower RAM. A bigger cache would store more frequently used data and instructions close to the CPU.`,
  );
  notes.push(`At ${c.clockGHz.toFixed(1)} GHz the clock produces ${c.clockGHz.toFixed(1)} billion pulses per second, so the CPU can carry out more FDE cycles each second than at a lower speed.`);
  if (e.relativeHeat > 4) notes.push(`This CPU produces about ${e.relativeHeat.toFixed(0)}× the heat of the starting CPU. Faster clocks and more cores need more power and cooling, and an overheating CPU slows itself down.`);
  return notes;
}
