/**
 * Quiz overlay questions drawn from the live CPU state (plan §5, M5):
 * "Which register holds the address of the next instruction?" and similar.
 */
import { createRng } from '@ss/question-engine';
import { microStep, REGISTERS, type CpuState, type MicroEvent, type Register } from './cpu';
import { formatWord } from './isa';

export interface LiveQuiz {
  id: string;
  question: string;
  options: string[];
  answer: string;
  explanation: string;
}

/** Every step's generic wording, used as wrong options for "what happens next?". */
const GENERIC_STEPS = [
  'The address in the PC is copied to the MAR',
  'The address in the MAR is sent along the address bus',
  'A read signal is sent along the control bus',
  'The instruction at that address is sent along the data bus to the MDR',
  'The PC is incremented',
  'The instruction is copied from the MDR to the CIR',
  'The control unit decodes the instruction in the CIR',
  'The address part of the instruction is copied from the CIR to the MAR',
  'The data is copied from the MDR to the ACC',
  'The ALU carries out the calculation and the result is stored in the ACC',
  'The value in the ACC is copied to the MDR',
];

const BUS_NAMES = { address: 'Address bus', data: 'Data bus', control: 'Control bus' } as const;

function withOptions(rng: ReturnType<typeof createRng>, answer: string, pool: string[], n = 4): string[] {
  const wrong = rng.shuffle([...new Set(pool.filter((p) => p !== answer))]).slice(0, n - 1);
  return rng.shuffle([answer, ...wrong]);
}

/** A question about the current state or the next step, or null when the CPU isn't running. */
export function liveQuiz(state: CpuState, seed: number): LiveQuiz | null {
  const preview = microStep(state).event;
  if (!preview) return null;
  const rng = createRng(seed);
  const makers: (() => LiveQuiz | null)[] = [
    () => ({
      id: 'next-step',
      question: 'What happens next?',
      options: withOptions(rng, preview.generic, GENERIC_STEPS),
      answer: preview.generic,
      explanation: preview.text,
    }),
    () => ({
      id: 'pc-role',
      question: 'Which register holds the address of the next instruction to be fetched?',
      options: [...REGISTERS],
      answer: 'PC',
      explanation: `The Program Counter (PC) holds the address of the next instruction. Right now it holds ${state.PC}.`,
    }),
    () => {
      const reg = rng.pick<Register>(['PC', 'MAR', 'MDR', 'ACC']);
      const answer = String(state[reg]);
      const pool = REGISTERS.map((r) => String(state[r])).concat(String(state[reg] + 1), String(Math.max(0, state[reg] - 1)));
      return {
        id: `value-${reg}`,
        question: `What value does the ${reg} hold now?`,
        options: withOptions(rng, answer, pool),
        answer,
        explanation: `The ${reg} holds ${answer}.`,
      };
    },
    () => {
      const reg = preview.changed.find((c): c is Register => (REGISTERS as readonly string[]).includes(c));
      if (!reg) return null;
      return {
        id: 'which-changes',
        question: 'Which register will change in the next step?',
        options: [...REGISTERS],
        answer: reg,
        explanation: preview.text,
      };
    },
    () => {
      const bus = preview.moves.find((m) => m.bus)?.bus;
      if (!bus) return null;
      return {
        id: 'which-bus',
        question: 'Which bus is used in the next step?',
        options: Object.values(BUS_NAMES),
        answer: BUS_NAMES[bus],
        explanation: preview.text,
      };
    },
    () => {
      if (state.next !== 'D' && state.next !== 'E1') return null;
      return {
        id: 'cir-holds',
        question: 'What does the CIR hold now?',
        options: withOptions(rng, formatWord(state.CIR, 'code'), [formatWord(state.MDR, 'code'), String(state.PC), String(state.MAR), String(state.ACC), formatWord(state.memory[state.PC] ?? 0, 'code')]),
        answer: formatWord(state.CIR, 'code'),
        explanation: `The Current Instruction Register holds the instruction being decoded and executed: ${formatWord(state.CIR, 'code')}.`,
      };
    },
  ];
  for (const make of rng.shuffle(makers)) {
    const q = make();
    if (q && new Set(q.options).size === q.options.length && q.options.includes(q.answer)) return q;
  }
  return null;
}

/** Re-exported for the UI's step log. */
export type { MicroEvent };
