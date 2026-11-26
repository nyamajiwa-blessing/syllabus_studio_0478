import { createRng, type Difficulty } from '@ss/question-engine';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  arqTimeline,
  arrivalOrder,
  bitsFrom,
  charBits,
  checkBlock,
  CHECKSUM_METHODS,
  classifyError,
  echoCheck,
  flipBit,
  interfere,
  makePackets,
  NETWORK_GENERATORS,
  nextTransmissionAfter,
  parityBit,
  parityBlock,
  passesParity,
  reassemble,
  sendPackets,
  withParity,
  type Bit,
  type Fault,
  type LinkState,
} from './index';

describe('packets', () => {
  it('splits a message with header, payload and trailer, and reassembles it', () => {
    const p = makePackets('HELLO WORLD', 4);
    expect(p.map((x) => x.payload)).toEqual(['HELL', 'O WO', 'RLD']);
    expect(p.map((x) => [x.number, x.total])).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
    expect(reassemble([p[2], p[0], p[1]].filter((x) => x !== undefined))).toBe('HELLO WORLD');
  });

  it('routes every packet from sender to receiver along real links', () => {
    const journeys = sendPackets(makePackets('The quick brown fox jumps', 3), {}, 7);
    for (const j of journeys) {
      expect(j.path[0]).toBe('S');
      expect(j.path.at(-1)).toBe('R');
      expect(j.times).toHaveLength(j.path.length);
      for (let k = 1; k < j.times.length; k++) expect(j.times[k]).toBeGreaterThan(j.times[k - 1] as number);
    }
  });

  it('sometimes delivers packets out of order, and reroutes around broken links', () => {
    let outOfOrder = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const order = arrivalOrder(sendPackets(makePackets('ABCDEFGHIJKLMNOPQRSTUVWX', 3), {}, seed, 0.5));
      if (order.some((n, i) => n !== i + 1)) outOfOrder++;
    }
    expect(outOfOrder).toBeGreaterThan(5);
    const broken: Record<string, LinkState> = { 'D-F': 'failed', 'D-G': 'failed', 'A-C': 'failed' };
    const j = sendPackets(makePackets('AB', 1), broken, 3);
    for (const x of j) expect(x.path.join('')).toMatch(/^SBEGR$/);
    const cut = sendPackets(makePackets('AB', 1), { 'F-R': 'failed', 'G-R': 'failed' }, 3);
    expect(cut.every((x) => x.arrives === null)).toBe(true);
  });

  it('avoids congested links when there is a quicker way', () => {
    const states: Record<string, LinkState> = { 'S-A': 'congested', 'A-C': 'congested', 'A-D': 'congested' };
    const j = sendPackets(makePackets('ABCDEFGH', 1), states, 11);
    expect(j.filter((x) => x.path[1] === 'A').length).toBeLessThan(3);
  });
});

describe('errors', () => {
  it('interferes with data in the three ways', () => {
    const rng = createRng(3);
    const sent = bitsFrom('1011001110001011');
    expect(classifyError(sent, interfere(sent, 'loss', rng).received)).toBe('loss');
    expect(classifyError(sent, interfere(sent, 'gain', rng).received)).toBe('gain');
    expect(classifyError(sent, interfere(sent, 'change', rng, 3).received)).toBe('change');
  });

  it('adds parity bits on the left', () => {
    expect(withParity(bitsFrom('1000001'), 'even').join('')).toBe('01000001');
    expect(withParity(bitsFrom('1000001'), 'odd').join('')).toBe('11000001');
    expect(parityBit(bitsFrom('1111111'), 'even')).toBe(1);
  });

  it('detects any single changed bit, but not two in one byte (property)', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom<Bit>(0, 1), { minLength: 7, maxLength: 7 }), fc.constantFrom('even' as const, 'odd' as const), fc.integer({ min: 0, max: 7 }), fc.integer({ min: 1, max: 7 }), (data, parity, i, gap) => {
        const byte = withParity(data, parity);
        expect(passesParity(byte, parity)).toBe(true);
        const one = byte.map((b, k) => (k === i ? ((1 - b) as Bit) : b));
        expect(passesParity(one, parity)).toBe(false);
        const j = (i + gap) % 8;
        const two = one.map((b, k) => (k === j ? ((1 - b) as Bit) : b));
        expect(passesParity(two, parity)).toBe(true);
      }),
    );
  });

  it('a parity block finds exactly the changed bit (property)', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 2, maxLength: 8 }), fc.constantFrom('even' as const, 'odd' as const), fc.nat(), fc.integer({ min: 0, max: 7 }), (text, parity, r, c) => {
        const block = parityBlock([...text].map((ch) => charBits(ch)), parity);
        expect(checkBlock(block).located).toBeNull();
        expect(checkBlock(block).badRows).toEqual([]);
        const row = r % block.rows.length;
        expect(checkBlock(flipBit(block, row, c)).located).toEqual({ row, column: c });
      }),
    );
  });

  it('computes checksums with each method, and the working matches', () => {
    const bytes = [200, 150, 100];
    expect(CHECKSUM_METHODS.map((m) => m.compute(bytes))).toEqual([194, 195, 195]);
    for (const m of CHECKSUM_METHODS) expect(m.working(bytes).at(-1)).toContain(String(m.compute(bytes)));
  });

  it('echo checks catch errors in either direction, but can’t tell which', () => {
    const rng = createRng(1);
    expect(echoCheck('HELLO', false, false, rng).errorDetected).toBe(false);
    const there = echoCheck('HELLO', true, false, rng);
    expect(there.errorDetected && !there.receiverCorrect).toBe(true);
    const back = echoCheck('HELLO', false, true, rng);
    expect(back.errorDetected && back.receiverCorrect).toBe(true);
    expect(back.explanation).toContain('on the way back');
  });
});

describe('ARQ', () => {
  it('sends, acknowledges and finishes with no faults', () => {
    const t = arqTimeline(3, new Map());
    expect(t.events.filter((e) => e.kind === 'send')).toHaveLength(3);
    expect(t.events.filter((e) => e.kind === 'ack-arrive')).toHaveLength(3);
    expect(t.events.at(-1)?.kind).toBe('done');
  });

  it('resends after a timeout, a negative acknowledgement, or a lost acknowledgement', () => {
    const faults = new Map<number, Fault>([
      [0, 'lose'],
      [2, 'corrupt'],
      [4, 'lose-ack'],
    ]);
    const t = arqTimeline(3, faults);
    expect(t.events.filter((e) => e.kind === 'send').map((e) => e.packet)).toEqual([1, 1, 2, 2, 3, 3]);
    expect(t.events.filter((e) => e.kind === 'timeout')).toHaveLength(2);
    expect(t.events.filter((e) => e.kind === 'nak-arrive')).toHaveLength(1);
    expect(t.events.filter((e) => e.kind === 'duplicate')).toHaveLength(1);
    expect(t.events.at(-1)?.kind).toBe('done');
    expect(nextTransmissionAfter(t, 0.1)).toBe(1);
  });

  it('always finishes when faults are limited, with events in time order (property)', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom<Fault | null>('lose', 'corrupt', 'lose-ack', null), { maxLength: 10 }), fc.integer({ min: 1, max: 5 }), (list, n) => {
        const faults = new Map<number, Fault>();
        list.forEach((f, i) => f && faults.set(i, f));
        const t = arqTimeline(n, faults);
        expect(t.events.at(-1)?.kind).toBe('done');
        for (let i = 1; i < t.events.length; i++) expect(t.events[i]?.t).toBeGreaterThanOrEqual(t.events[i - 1]?.t as number);
      }),
    );
  });
});

describe('generators', () => {
  it('generate markable questions at every difficulty, and model answers score full marks', () => {
    for (const g of NETWORK_GENERATORS) {
      for (const d of [1, 2, 3] as Difficulty[]) {
        for (let seed = 1; seed <= 30; seed++) {
          const q = g.generate(seed, d);
          expect(q.syllabusRef).toMatch(/^2\.[12]\.\d$/);
          const response = Object.fromEntries(q.markScheme.map((m) => [m.id, m.description]));
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const r = (g as any).mark(response, q.expected);
          expect(r.score, `${g.id} seed ${seed} d${d}`).toBe(r.maxScore);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          expect((g as any).mark({}, q.expected).score).toBe(0);
        }
      }
    }
  });

  it('is reproducible from the seed', () => {
    for (const g of NETWORK_GENERATORS) expect(g.generate(4271, 2)).toEqual(g.generate(4271, 2));
  });
});
