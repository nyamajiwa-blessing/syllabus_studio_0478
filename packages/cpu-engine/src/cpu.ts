/**
 * A Von Neumann teaching CPU, run one micro-step at a time (syllabus 3.1.2).
 *
 * Each micro-step is described in the language of Cambridge mark schemes: which
 * register a value is copied to, which bus carries it, and which signal the
 * control unit sends.
 */
import { decode, formatInstruction, formatWord, meaning, MEMORY_SIZE, WORD_MAX, WORD_MIN, type CellKind, type Instruction, type Mnemonic, type Program } from './isa';

export const REGISTERS = ['PC', 'MAR', 'MDR', 'CIR', 'ACC'] as const;
export type Register = (typeof REGISTERS)[number];
export type Location = Register | 'ALU' | 'CU' | 'memory' | 'input' | 'output';
export type Bus = 'address' | 'data' | 'control';
export type Stage = 'fetch' | 'decode' | 'execute';

export const REGISTER_NAMES: Record<Register, string> = {
  PC: 'Program Counter',
  MAR: 'Memory Address Register',
  MDR: 'Memory Data Register',
  CIR: 'Current Instruction Register',
  ACC: 'Accumulator',
};

/** One movement of a value, for the animation. */
export interface Move {
  from: Location;
  to: Location;
  value: string;
  bus?: Bus;
}

export interface MicroEvent {
  stage: Stage;
  /** Mark-scheme style description with the actual values. */
  text: string;
  /** The same step without values, used for quiz options. */
  generic: string;
  moves: Move[];
  /** Registers (and memory/output) whose contents changed. */
  changed: (Register | 'memory' | 'output')[];
  /** The memory address being read or written, if any. */
  memoryAddress?: number;
  signal?: 'read' | 'write';
}

export type Status = 'ready' | 'waiting-input' | 'halted' | 'error';

export interface CpuState {
  memory: number[];
  kinds: CellKind[];
  PC: number;
  MAR: number;
  MDR: number;
  CIR: number;
  ACC: number;
  /** The next micro-step: F1–F6 (fetch), D (decode), E1… (execute). */
  next: string;
  status: Status;
  error?: string;
  /** Values queued for INP. */
  inputs: number[];
  outputs: number[];
  /** Instructions completed. */
  instructions: number;
}

export function createCpu(program: Pick<Program, 'memory' | 'kinds'>, inputs: number[] = []): CpuState {
  return {
    memory: [...program.memory],
    kinds: [...program.kinds],
    PC: 0,
    MAR: 0,
    MDR: 0,
    CIR: 0,
    ACC: 0,
    next: 'F1',
    status: 'ready',
    inputs: [...inputs],
    outputs: [],
    instructions: 0,
  };
}

/** The stage a micro-step id belongs to. */
export function stageOf(id: string): Stage {
  return id === 'D' ? 'decode' : id.startsWith('E') ? 'execute' : 'fetch';
}

export function provideInput(s: CpuState, value: number): CpuState {
  return { ...s, inputs: [...s.inputs, value], status: s.status === 'waiting-input' ? 'ready' : s.status };
}

const clone = (s: CpuState): CpuState => ({ ...s, memory: [...s.memory], kinds: [...s.kinds], inputs: [...s.inputs], outputs: [...s.outputs] });

function fail(s: CpuState, message: string): { state: CpuState; event: null } {
  return { state: { ...s, status: 'error', error: message }, event: null };
}

const cell = (s: CpuState, a: number) => formatWord(s.memory[a] as number, s.kinds[a]);

/** Execute steps for each instruction. Each returns its event; the last one ends the cycle. */
type ExecStep = (s: CpuState, x: number) => MicroEvent | { error: string } | 'wait';

const operandToMar: ExecStep = (s, x) => {
  s.MAR = x;
  return {
    stage: 'execute',
    text: `The address part of the instruction (${x}) is copied from the CIR to the MAR.`,
    generic: 'The address part of the instruction is copied from the CIR to the MAR',
    moves: [{ from: 'CIR', to: 'MAR', value: String(x) }],
    changed: ['MAR'],
  };
};

const readRequest: ExecStep = (s) => ({
  stage: 'execute',
  text: `The address in the MAR (${s.MAR}) is sent along the address bus, and the control unit sends a read signal along the control bus.`,
  generic: 'The address is sent along the address bus and a read signal is sent along the control bus',
  moves: [
    { from: 'MAR', to: 'memory', value: String(s.MAR), bus: 'address' },
    { from: 'CU', to: 'memory', value: 'read', bus: 'control' },
  ],
  changed: [],
  memoryAddress: s.MAR,
  signal: 'read',
});

const dataToMdr: ExecStep = (s) => {
  s.MDR = s.memory[s.MAR] as number;
  return {
    stage: 'execute',
    text: `The data at address ${s.MAR} (${s.MDR}) is sent along the data bus to the MDR.`,
    generic: 'The data at that address is sent along the data bus to the MDR',
    moves: [{ from: 'memory', to: 'MDR', value: String(s.MDR), bus: 'data' }],
    changed: ['MDR'],
    memoryAddress: s.MAR,
  };
};

function inRange(n: number): boolean {
  return n >= WORD_MIN && n <= WORD_MAX;
}

const alu =
  (op: 'add' | 'sub'): ExecStep =>
  (s) => {
    const before = s.ACC;
    const result = op === 'add' ? before + s.MDR : before - s.MDR;
    if (!inRange(result)) return { error: `Overflow: ${before} ${op === 'add' ? '+' : '−'} ${s.MDR} = ${result}, which is too big to store in the ACC (${WORD_MIN} to ${WORD_MAX}).` };
    s.ACC = result;
    return {
      stage: 'execute',
      text: `The ALU ${op === 'add' ? `adds the value in the MDR (${s.MDR}) to the value in the ACC (${before})` : `subtracts the value in the MDR (${s.MDR}) from the value in the ACC (${before})`}. The result (${result}) is stored in the ACC.`,
      generic: 'The ALU carries out the calculation and the result is stored in the ACC',
      moves: [
        { from: 'MDR', to: 'ALU', value: String(s.MDR) },
        { from: 'ALU', to: 'ACC', value: String(result) },
      ],
      changed: ['ACC'],
    };
  };

const EXECUTE: Record<Mnemonic, ExecStep[]> = {
  LDA: [
    operandToMar,
    readRequest,
    dataToMdr,
    (s) => {
      s.ACC = s.MDR;
      return {
        stage: 'execute',
        text: `The data is copied from the MDR to the ACC (${s.ACC}).`,
        generic: 'The data is copied from the MDR to the ACC',
        moves: [{ from: 'MDR', to: 'ACC', value: String(s.ACC) }],
        changed: ['ACC'],
      };
    },
  ],
  ADD: [operandToMar, readRequest, dataToMdr, alu('add')],
  SUB: [operandToMar, readRequest, dataToMdr, alu('sub')],
  STA: [
    operandToMar,
    (s) => {
      s.MDR = s.ACC;
      return {
        stage: 'execute',
        text: `The value in the ACC (${s.ACC}) is copied to the MDR.`,
        generic: 'The value in the ACC is copied to the MDR',
        moves: [{ from: 'ACC', to: 'MDR', value: String(s.ACC) }],
        changed: ['MDR'],
      };
    },
    (s) => {
      s.memory[s.MAR] = s.MDR;
      s.kinds[s.MAR] = 'data';
      return {
        stage: 'execute',
        text: `The address (${s.MAR}) is sent along the address bus, the data in the MDR (${s.MDR}) along the data bus, and a write signal along the control bus. Address ${s.MAR} now holds ${s.MDR}.`,
        generic: 'The address is sent along the address bus, the data along the data bus, and a write signal along the control bus',
        moves: [
          { from: 'MAR', to: 'memory', value: String(s.MAR), bus: 'address' },
          { from: 'MDR', to: 'memory', value: String(s.MDR), bus: 'data' },
          { from: 'CU', to: 'memory', value: 'write', bus: 'control' },
        ],
        changed: ['memory'],
        memoryAddress: s.MAR,
        signal: 'write',
      };
    },
  ],
  INP: [
    (s) => {
      if (s.inputs.length === 0) return 'wait';
      const v = s.inputs.shift() as number;
      if (!inRange(v)) return { error: `${v} is too big to store in the ACC (${WORD_MIN} to ${WORD_MAX}).` };
      s.ACC = v;
      return {
        stage: 'execute',
        text: `The value from the input device (${v}) is stored in the ACC.`,
        generic: 'The value from the input device is stored in the ACC',
        moves: [{ from: 'input', to: 'ACC', value: String(v) }],
        changed: ['ACC'],
      };
    },
  ],
  OUT: [
    (s) => {
      s.outputs.push(s.ACC);
      return {
        stage: 'execute',
        text: `The value in the ACC (${s.ACC}) is sent to the output device.`,
        generic: 'The value in the ACC is sent to the output device',
        moves: [{ from: 'ACC', to: 'output', value: String(s.ACC) }],
        changed: ['output'],
      };
    },
  ],
  JMP: [
    (s, x) => {
      s.PC = x;
      return {
        stage: 'execute',
        text: `The address part of the instruction (${x}) is copied from the CIR to the PC, so the next instruction will be fetched from address ${x}.`,
        generic: 'The address part of the instruction is copied from the CIR to the PC',
        moves: [{ from: 'CIR', to: 'PC', value: String(x) }],
        changed: ['PC'],
      };
    },
  ],
  BRZ: [
    (s, x) => {
      if (s.ACC === 0) {
        s.PC = x;
        return {
          stage: 'execute',
          text: `The ALU checks whether the ACC is zero. It is, so the address part of the instruction (${x}) is copied to the PC: the next instruction will be fetched from address ${x}.`,
          generic: 'The ALU checks whether the ACC is zero, and the PC is changed if it is',
          moves: [
            { from: 'ACC', to: 'ALU', value: '0' },
            { from: 'CIR', to: 'PC', value: String(x) },
          ],
          changed: ['PC'],
        };
      }
      return {
        stage: 'execute',
        text: `The ALU checks whether the ACC is zero. It holds ${s.ACC}, so the PC is not changed (${s.PC}).`,
        generic: 'The ALU checks whether the ACC is zero, and the PC is changed if it is',
        moves: [{ from: 'ACC', to: 'ALU', value: String(s.ACC) }],
        changed: [],
      };
    },
  ],
  HLT: [
    (s) => {
      s.status = 'halted';
      return { stage: 'execute', text: 'The program stops (HLT).', generic: 'The program stops', moves: [], changed: [] };
    },
  ],
};

/** The instruction in the CIR, once decoded. */
export function currentInstruction(s: CpuState): Instruction | null {
  return decode(s.CIR);
}

/**
 * Carry out one micro-step. Returns null for the event when nothing happened:
 * the CPU has halted, hit an error, or is waiting for input.
 */
export function microStep(prev: CpuState): { state: CpuState; event: MicroEvent | null } {
  if (prev.status !== 'ready') return { state: prev, event: null };
  const s = clone(prev);
  let event: MicroEvent;
  switch (s.next) {
    case 'F1':
      if (s.PC >= MEMORY_SIZE) return fail(s, `The PC holds ${s.PC}, but the last address is ${MEMORY_SIZE - 1}. Does the program end with HLT?`);
      s.MAR = s.PC;
      event = {
        stage: 'fetch',
        text: `The address in the PC (${s.PC}) is copied to the MAR.`,
        generic: 'The address in the PC is copied to the MAR',
        moves: [{ from: 'PC', to: 'MAR', value: String(s.PC) }],
        changed: ['MAR'],
      };
      s.next = 'F2';
      break;
    case 'F2':
      event = {
        stage: 'fetch',
        text: `The address in the MAR (${s.MAR}) is sent along the address bus to memory.`,
        generic: 'The address in the MAR is sent along the address bus',
        moves: [{ from: 'MAR', to: 'memory', value: String(s.MAR), bus: 'address' }],
        changed: [],
        memoryAddress: s.MAR,
      };
      s.next = 'F3';
      break;
    case 'F3':
      event = {
        stage: 'fetch',
        text: 'The control unit sends a read signal along the control bus.',
        generic: 'A read signal is sent along the control bus',
        moves: [{ from: 'CU', to: 'memory', value: 'read', bus: 'control' }],
        changed: [],
        memoryAddress: s.MAR,
        signal: 'read',
      };
      s.next = 'F4';
      break;
    case 'F4':
      s.MDR = s.memory[s.MAR] as number;
      event = {
        stage: 'fetch',
        text: `The instruction at address ${s.MAR} (${cell(s, s.MAR)}) is sent along the data bus to the MDR.`,
        generic: 'The instruction at that address is sent along the data bus to the MDR',
        moves: [{ from: 'memory', to: 'MDR', value: String(s.MDR), bus: 'data' }],
        changed: ['MDR'],
        memoryAddress: s.MAR,
      };
      s.next = 'F5';
      break;
    case 'F5':
      s.PC += 1;
      event = {
        stage: 'fetch',
        text: `The PC is incremented by 1 (now ${s.PC}), so it holds the address of the next instruction.`,
        generic: 'The PC is incremented',
        moves: [],
        changed: ['PC'],
      };
      s.next = 'F6';
      break;
    case 'F6':
      s.CIR = s.MDR;
      event = {
        stage: 'fetch',
        text: `The instruction is copied from the MDR to the CIR.`,
        generic: 'The instruction is copied from the MDR to the CIR',
        moves: [{ from: 'MDR', to: 'CIR', value: String(s.CIR) }],
        changed: ['CIR'],
      };
      s.next = 'D';
      break;
    case 'D': {
      const i = decode(s.CIR);
      if (!i) return fail(s, `${s.CIR} isn't a valid instruction, so the control unit can't decode it. Has the PC run into data?`);
      event = {
        stage: 'decode',
        text: `The control unit decodes the instruction in the CIR: ${formatInstruction(i)} means ${meaning(i)}.`,
        generic: 'The control unit decodes the instruction in the CIR',
        moves: [{ from: 'CIR', to: 'CU', value: formatInstruction(i) }],
        changed: [],
      };
      s.next = 'E1';
      break;
    }
    default: {
      const i = decode(s.CIR) as Instruction;
      const steps = EXECUTE[i.mnemonic];
      const k = Number(s.next.slice(1)) - 1;
      const out = (steps[k] as ExecStep)(s, i.operand);
      if (out === 'wait') return { state: { ...prev, status: 'waiting-input' }, event: null };
      if ('error' in out) return fail(s, out.error);
      event = out;
      if (k + 1 < steps.length) s.next = `E${k + 2}`;
      else {
        s.next = 'F1';
        s.instructions += 1;
      }
    }
  }
  return { state: s, event };
}

/** Run micro-steps until the current instruction has been fetched, decoded and executed. */
export function stepInstruction(prev: CpuState): { state: CpuState; events: MicroEvent[] } {
  const events: MicroEvent[] = [];
  let s = prev;
  do {
    const r = microStep(s);
    if (!r.event) return { state: r.state, events };
    s = r.state;
    events.push(r.event);
  } while (s.next !== 'F1' && s.status === 'ready');
  return { state: s, events };
}

export interface RunResult {
  state: CpuState;
  outputs: number[];
  /** Why the run ended. */
  ended: 'halted' | 'error' | 'waiting-input' | 'limit';
}

/** Run until HLT, an error, missing input, or the instruction limit (to stop endless loops). */
export function run(start: CpuState, maxInstructions = 1000): RunResult {
  let s = start;
  for (let n = 0; n < maxInstructions && s.status === 'ready'; n++) s = stepInstruction(s).state;
  const ended = s.status === 'ready' ? 'limit' : s.status;
  return { state: s, outputs: s.outputs, ended };
}
