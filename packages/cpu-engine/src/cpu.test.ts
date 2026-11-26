import { createRng, type Difficulty } from '@ss/question-engine';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  assemble,
  BASELINE,
  createCpu,
  decode,
  encode,
  estimate,
  FDE_GENERATORS,
  FETCH_STEPS,
  formatWord,
  liveQuiz,
  microStep,
  MNEMONICS,
  parseWord,
  performanceNotes,
  provideInput,
  run,
  SAMPLE_PROGRAMS,
  stepInstruction,
  WORKLOADS,
  type CpuState,
  type MicroEvent,
  type Program,
} from './index';

function load(source: string): Program {
  const r = assemble(source);
  if (!r.ok) throw new Error(r.errors.map((e) => `${e.line}: ${e.message}`).join('\n'));
  return r.program;
}

describe('instruction set', () => {
  it('encodes and decodes every instruction', () => {
    for (const m of MNEMONICS) {
      const word = encode(m, ['LDA', 'STA', 'ADD', 'SUB', 'JMP', 'BRZ'].includes(m) ? 17 : 0);
      const back = decode(word);
      expect(back?.mnemonic).toBe(m);
      expect(parseWord(formatWord(word, 'code'))).toBe(word);
    }
  });

  it('rejects words that are not instructions', () => {
    for (const w of [-1, 900, 132, 501, 999]) expect(decode(w)).toBeNull();
    expect(parseWord('lda 5')).toBe(105);
    expect(parseWord('LDA')).toBeNull();
    expect(parseWord('OUT 3')).toBeNull();
    expect(parseWord('42')).toBe(42);
  });
});

describe('assembler', () => {
  it('resolves labels and places data after the code', () => {
    const p = load('  LDA X // load\nX DAT 9');
    expect(p.memory.slice(0, 2)).toEqual([101, 9]);
    expect(p.kinds.slice(0, 2)).toEqual(['code', 'data']);
    expect(p.labels).toEqual({ X: 1 });
    expect(p.lineOf.slice(0, 3)).toEqual([1, 2, null]);
  });

  it('explains mistakes with line numbers', () => {
    const r = assemble('LDA\nMUL 3\nADD NOWHERE\nOUT 4\nSTA 40\nX DAT 1\nX DAT 2\nY DAT 1000');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.map((e) => e.line)).toEqual([1, 2, 3, 4, 5, 7, 8]);
    expect(r.errors[0]?.message).toContain('needs an address');
    expect(r.errors[1]?.message).toContain('MUL');
  });

  it('refuses programs longer than memory', () => {
    const r = assemble(Array(33).fill('OUT').join('\n'));
    expect(r.ok).toBe(false);
  });
});

describe('fetch–decode–execute', () => {
  const steps = (s: CpuState, n: number) => {
    const events: MicroEvent[] = [];
    for (let i = 0; i < n; i++) {
      const r = microStep(s);
      s = r.state;
      if (r.event) events.push(r.event);
    }
    return { s, events };
  };

  it('fetches in the mark-scheme order, with the right buses', () => {
    const { s, events } = steps(createCpu(load('LDA 3\nHLT\nHLT\nDAT 25')), 7);
    expect(events.map((e) => e.generic).slice(0, 6)).toEqual(FETCH_STEPS);
    expect(events.map((e) => e.moves.find((m) => m.bus)?.bus)).toEqual([undefined, 'address', 'control', 'data', undefined, undefined, undefined]);
    expect(events[6]?.stage).toBe('decode');
    expect(events[6]?.text).toBe('The control unit decodes the instruction in the CIR: LDA 3 means load the value at address 3 into the ACC.');
    expect({ PC: s.PC, MAR: s.MAR, MDR: s.MDR, CIR: s.CIR }).toEqual({ PC: 1, MAR: 0, MDR: 103, CIR: 103 });
  });

  it('executes LDA as operand → MAR, read, data → MDR, MDR → ACC', () => {
    const r = stepInstruction(createCpu(load('LDA 3\nHLT\nHLT\nDAT 25')));
    expect(r.events.filter((e) => e.stage === 'execute').map((e) => e.generic)).toEqual([
      'The address part of the instruction is copied from the CIR to the MAR',
      'The address is sent along the address bus and a read signal is sent along the control bus',
      'The data at that address is sent along the data bus to the MDR',
      'The data is copied from the MDR to the ACC',
    ]);
    expect(r.state.ACC).toBe(25);
    expect(r.state.MAR).toBe(3);
    expect(r.state.next).toBe('F1');
    expect(r.state.instructions).toBe(1);
  });

  it('writes to memory with STA, and the cell becomes data', () => {
    const p = load('LDA 4\nSTA 0\nHLT\nHLT\nDAT 7');
    let s = stepInstruction(createCpu(p)).state;
    const r = stepInstruction(s);
    s = r.state;
    expect(s.memory[0]).toBe(7);
    expect(s.kinds[0]).toBe('data');
    expect(r.events.at(-1)?.signal).toBe('write');
  });

  it('runs the sample programs', () => {
    for (const sample of SAMPLE_PROGRAMS) {
      const result = run(createCpu(load(sample.source), sample.inputs));
      expect(result.ended, sample.id).toBe('halted');
      expect(result.outputs, sample.id).toEqual(sample.expectedOutputs);
    }
  });

  it('waits for input, then carries on', () => {
    const p = load(SAMPLE_PROGRAMS.find((s) => s.id === 'double')?.source ?? '');
    let r = run(createCpu(p));
    expect(r.ended).toBe('waiting-input');
    r = run(provideInput(r.state, 6));
    expect(r.outputs).toEqual([12]);
  });

  it('BRZ only branches when the ACC is zero', () => {
    const p = load('BRZ 3\nOUT\nHLT\nHLT');
    const taken = run(createCpu(p));
    expect(taken.outputs).toEqual([]);
    const s = { ...createCpu(p), ACC: 4 };
    expect(run(s).outputs).toEqual([4]);
  });

  it('stops with a clear error on data, overflow, running off the end, and endless loops', () => {
    expect(run(createCpu(load('DAT 950'))).state.error).toContain("isn't a valid instruction");
    expect(run(createCpu(load('LDA 3\nADD 3\nHLT\nDAT 600'))).state.error).toContain('Overflow');
    const noHalt = createCpu(load('OUT'));
    noHalt.memory.fill(600);
    expect(run(noHalt).state.error).toContain('HLT');
    expect(run(createCpu(load('L JMP L'))).ended).toBe('limit');
  });

  it('keeps PC, MAR and memory within range for any program (property)', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -999, max: 999 }), { minLength: 32, maxLength: 32 }), fc.array(fc.integer({ min: -50, max: 50 }), { maxLength: 5 }), (memory, inputs) => {
        const r = run(createCpu({ memory, kinds: memory.map(() => 'code' as const) }, inputs), 200);
        const s = r.state;
        expect(s.MAR).toBeGreaterThanOrEqual(0);
        expect(s.MAR).toBeLessThan(32);
        expect(s.PC).toBeLessThanOrEqual(32);
        expect(s.ACC).toBeGreaterThanOrEqual(-999);
        expect(s.ACC).toBeLessThanOrEqual(999);
        expect(s.memory).toHaveLength(32);
      }),
      { numRuns: 300 },
    );
  });
});

describe('live quiz', () => {
  it('asks valid questions at every micro-step of a sample program', () => {
    const sample = SAMPLE_PROGRAMS.find((s) => s.id === 'countdown');
    let s = createCpu(load(sample?.source ?? ''), [2]);
    let asked = 0;
    for (let i = 0; i < 200 && s.status === 'ready'; i++) {
      const q = liveQuiz(s, i);
      if (q) {
        asked++;
        expect(q.options).toContain(q.answer);
        expect(new Set(q.options).size).toBe(q.options.length);
      }
      s = microStep(s).state;
    }
    expect(asked).toBeGreaterThan(50);
    expect(liveQuiz(s, 1)).toBeNull();
  });

  it('"what happens next" matches the step that then happens', () => {
    let s = createCpu(load(SAMPLE_PROGRAMS[0]?.source ?? ''));
    for (let seed = 0; seed < 60 && s.status === 'ready'; seed++) {
      const q = liveQuiz(s, seed);
      const r = microStep(s);
      if (q?.id === 'next-step') expect(r.event?.generic).toBe(q.answer);
      s = r.state;
    }
  });
});

describe('performance model', () => {
  const w = WORKLOADS[0];
  if (!w) throw new Error('no workloads');

  it('gets faster with a faster clock, more cache and (for parallel work) more cores', () => {
    const base = estimate(BASELINE, w).seconds;
    expect(estimate({ ...BASELINE, clockGHz: 4 }, w).seconds).toBeCloseTo(base / 2);
    expect(estimate({ ...BASELINE, cacheKiB: 8192 }, w).seconds).toBeLessThan(base);
    expect(estimate({ ...BASELINE, cores: 4 }, w).seconds).toBeLessThan(base / 2.5);
  });

  it('shows the limits: idle cores, a cache that already fits, heat', () => {
    const game = WORKLOADS.find((x) => x.id === 'game');
    if (!game) throw new Error('no game workload');
    expect(estimate({ ...BASELINE, cores: 8 }, game).coreSpeedup).toBeLessThan(1.1);
    expect(estimate({ ...BASELINE, cacheKiB: 16384 }, w).seconds).toBeCloseTo(estimate({ ...BASELINE, cacheKiB: 8192 }, w).seconds);
    expect(performanceNotes({ cores: 8, clockGHz: 4.5, cacheKiB: 512 }, game).join(' ')).toMatch(/barely help.*heat/s);
  });

  it('never gets slower when cache or clock improves (property)', () => {
    fc.assert(
      fc.property(fc.constantFrom(...WORKLOADS), fc.constantFrom(1, 2, 4, 8), fc.integer({ min: 10, max: 50 }), fc.integer({ min: 8, max: 14 }), (wl, cores, clock10, cacheLog) => {
        const c = { cores, clockGHz: clock10 / 10, cacheKiB: 2 ** cacheLog };
        const t = estimate(c, wl).seconds;
        expect(estimate({ ...c, cacheKiB: c.cacheKiB * 2 }, wl).seconds).toBeLessThanOrEqual(t);
        expect(estimate({ ...c, clockGHz: c.clockGHz + 0.5 }, wl).seconds).toBeLessThan(t);
      }),
    );
  });
});

describe('generators', () => {
  it('generate markable questions at every difficulty, and model answers score full marks', () => {
    for (const g of FDE_GENERATORS) {
      for (const d of [1, 2, 3] as Difficulty[]) {
        for (let seed = 1; seed <= 25; seed++) {
          const q = g.generate(seed, d);
          expect(q.syllabusRef).toMatch(/^3\.1\.[1-4]$/);
          const response = Object.fromEntries(q.markScheme.map((m) => [m.id, m.description.replace(/^[A-Z]+: /, '')]));
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const result = (g as any).mark(response, q.expected);
          expect(result.score, `${g.id} seed ${seed} d${d}`).toBe(result.maxScore);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          expect((g as any).mark({}, q.expected).score).toBe(0);
        }
      }
    }
  });

  it('is reproducible from the seed', () => {
    for (const g of FDE_GENERATORS) expect(g.generate(4271, 2)).toEqual(g.generate(4271, 2));
  });

  it('accepts instructions written as code or mnemonic in the register question', () => {
    const g = FDE_GENERATORS.find((x) => x.id === 'fde.trace-registers');
    if (!g) throw new Error('missing');
    const q = g.generate(7, 2);
    const e = q.expected as unknown as { answers: Record<string, string> };
    const cir = e.answers.CIR as string;
    const code = String(parseWord(cir));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r = (g as any).mark({ ...e.answers, CIR: code, MDR: cir.toLowerCase() }, q.expected);
    expect(r.score).toBe(r.maxScore);
  });

  it('uses the CPU for register answers: after the fetch, PC = start + 1 and MAR = start', () => {
    const g = FDE_GENERATORS.find((x) => x.id === 'fde.trace-registers');
    if (!g) throw new Error('missing');
    for (let seed = 1; seed < 30; seed++) {
      const q = g.generate(seed, 2);
      const a = (q.expected as unknown as { answers: Record<string, string> }).answers;
      expect(Number(a.PC)).toBe(Number(a.MAR) + 1);
      expect(a.MDR).toBe(a.CIR);
    }
    expect(createRng(1).int(0, 0)).toBe(0);
  });
});
