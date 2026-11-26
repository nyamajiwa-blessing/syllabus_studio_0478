/**
 * The teaching CPU's instruction set (syllabus 3.1.4).
 *
 * The particular mnemonics are not examined; the idea is. Each CPU has an
 * instruction set: the list of machine code instructions it can process.
 *
 * Instructions and data share one memory (the stored-program concept of the
 * Von Neumann architecture). A memory word is a denary number from -999 to 999.
 * An instruction is stored as opcode × 100 + address, e.g. LDA 20 is 120.
 */
export const MEMORY_SIZE = 32;
export const WORD_MIN = -999;
export const WORD_MAX = 999;

export const MNEMONICS = ['HLT', 'LDA', 'STA', 'ADD', 'SUB', 'INP', 'OUT', 'JMP', 'BRZ'] as const;
export type Mnemonic = (typeof MNEMONICS)[number];

export const OPCODES: Record<Mnemonic, number> = { HLT: 0, LDA: 1, STA: 2, ADD: 3, SUB: 4, INP: 5, OUT: 6, JMP: 7, BRZ: 8 };

/** Instructions whose second part is a memory address. */
export const TAKES_ADDRESS: ReadonlySet<Mnemonic> = new Set(['LDA', 'STA', 'ADD', 'SUB', 'JMP', 'BRZ']);

export interface InstructionInfo {
  mnemonic: Mnemonic;
  summary: string;
}

export const INSTRUCTION_SET: readonly InstructionInfo[] = [
  { mnemonic: 'LDA', summary: 'Load the value at an address into the ACC' },
  { mnemonic: 'STA', summary: 'Store the value in the ACC at an address' },
  { mnemonic: 'ADD', summary: 'Add the value at an address to the ACC' },
  { mnemonic: 'SUB', summary: 'Subtract the value at an address from the ACC' },
  { mnemonic: 'INP', summary: 'Take a value from the input device into the ACC' },
  { mnemonic: 'OUT', summary: 'Send the value in the ACC to the output device' },
  { mnemonic: 'JMP', summary: 'Jump: fetch the next instruction from an address' },
  { mnemonic: 'BRZ', summary: 'Branch to an address if the ACC is zero' },
  { mnemonic: 'HLT', summary: 'Stop the program' },
];

export interface Instruction {
  mnemonic: Mnemonic;
  /** The address part; 0 for instructions without one. */
  operand: number;
}

export function encode(mnemonic: Mnemonic, operand = 0): number {
  return OPCODES[mnemonic] * 100 + operand;
}

/** The instruction a word holds, or null if it isn't a valid instruction. */
export function decode(word: number): Instruction | null {
  if (!Number.isInteger(word) || word < 0 || word > 899) return null;
  const mnemonic = MNEMONICS[Math.floor(word / 100)];
  const operand = word % 100;
  if (!mnemonic) return null;
  if (TAKES_ADDRESS.has(mnemonic) ? operand >= MEMORY_SIZE : operand !== 0) return null;
  return { mnemonic, operand };
}

export function formatInstruction(i: Instruction): string {
  return TAKES_ADDRESS.has(i.mnemonic) ? `${i.mnemonic} ${i.operand}` : i.mnemonic;
}

/** What the instruction means, for the decode step. */
export function meaning(i: Instruction): string {
  const x = i.operand;
  switch (i.mnemonic) {
    case 'LDA':
      return `load the value at address ${x} into the ACC`;
    case 'STA':
      return `store the value in the ACC at address ${x}`;
    case 'ADD':
      return `add the value at address ${x} to the ACC`;
    case 'SUB':
      return `subtract the value at address ${x} from the ACC`;
    case 'INP':
      return 'take a value from the input device into the ACC';
    case 'OUT':
      return 'send the value in the ACC to the output device';
    case 'JMP':
      return `jump: the next instruction will be fetched from address ${x}`;
    case 'BRZ':
      return `branch to address ${x} if the ACC is zero`;
    case 'HLT':
      return 'stop the program';
  }
}

export type CellKind = 'code' | 'data';

/** A word as a learner should see it: an instruction for code cells, a number for data. */
export function formatWord(word: number, kind: CellKind = 'data'): string {
  if (kind === 'code') {
    const i = decode(word);
    if (i) return formatInstruction(i);
  }
  return String(word);
}

/** Parse "LDA 20", "lda 20" or "120" into a word. Null if it isn't one. */
export function parseWord(text: string): number | null {
  const t = text.trim().toUpperCase().replace(/\s+/g, ' ');
  if (/^[+-]?\d+$/.test(t)) {
    const n = Number(t);
    return n >= WORD_MIN && n <= WORD_MAX ? n : null;
  }
  const [m, a, extra] = t.split(' ');
  if (extra !== undefined || !MNEMONICS.includes(m as Mnemonic)) return null;
  const mnemonic = m as Mnemonic;
  if (!TAKES_ADDRESS.has(mnemonic)) return a === undefined ? encode(mnemonic) : null;
  if (a === undefined || !/^\d+$/.test(a) || Number(a) >= MEMORY_SIZE) return null;
  return encode(mnemonic, Number(a));
}

// ---- assembler ---------------------------------------------------------------------------------

export interface Program {
  memory: number[];
  kinds: CellKind[];
  /** Label → address. */
  labels: Record<string, number>;
  /** The source line (1-based) for each address, or null. */
  lineOf: (number | null)[];
}

export interface AssemblyError {
  line: number;
  message: string;
}

export type AssemblyResult = { ok: true; program: Program } | { ok: false; errors: AssemblyError[] };

const LABEL = /^[A-Za-z][A-Za-z0-9]*$/;

/**
 * Assemble a program. One instruction or DAT per line, optionally after a label:
 *   LOOP  SUB ONE
 *   ONE   DAT 1
 * Comments start with // or ;.
 */
export function assemble(source: string): AssemblyResult {
  const errors: AssemblyError[] = [];
  const rows: { line: number; label?: string; op: string; arg?: string }[] = [];
  source.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    const text = raw.replace(/(\/\/|;).*$/, '').trim();
    if (!text) return;
    const tokens = text.split(/\s+/);
    let label: string | undefined;
    const first = (tokens[0] as string).toUpperCase();
    if (!MNEMONICS.includes(first as Mnemonic) && first !== 'DAT') {
      label = tokens.shift();
      if (!label || !LABEL.test(label)) {
        errors.push({ line, message: `“${label}” isn't an instruction. Labels must start with a letter and use only letters and digits.` });
        return;
      }
    }
    const op = tokens[0]?.toUpperCase();
    // "MUL 3" or "FOO": the first word was meant as an instruction, not a label.
    if (label && (!op || !(MNEMONICS.includes(op as Mnemonic) || op === 'DAT'))) {
      errors.push({ line, message: `“${label}” isn't in this CPU's instruction set.` });
      return;
    }
    if (!op) return;
    if (tokens.length > 2) {
      errors.push({ line, message: `Too many parts: write one instruction per line, e.g. “ADD 20”.` });
      return;
    }
    rows.push({ line, label, op, arg: tokens[1] });
  });

  if (rows.length > MEMORY_SIZE) errors.push({ line: rows[MEMORY_SIZE]?.line ?? 1, message: `The program needs ${rows.length} memory locations, but there are only ${MEMORY_SIZE} (addresses 0 to ${MEMORY_SIZE - 1}).` });

  const labels: Record<string, number> = {};
  rows.forEach((r, address) => {
    if (!r.label) return;
    const key = r.label.toUpperCase();
    if (key in labels) errors.push({ line: r.line, message: `The label ${r.label} is used twice.` });
    else labels[key] = address;
  });

  const memory = Array<number>(MEMORY_SIZE).fill(0);
  const kinds = Array<CellKind>(MEMORY_SIZE).fill('data');
  const lineOf = Array<number | null>(MEMORY_SIZE).fill(null);
  rows.slice(0, MEMORY_SIZE).forEach((r, address) => {
    lineOf[address] = r.line;
    if (r.op === 'DAT') {
      const value = r.arg === undefined ? 0 : Number(r.arg);
      if (r.arg !== undefined && !/^[+-]?\d+$/.test(r.arg)) errors.push({ line: r.line, message: `DAT needs a whole number, e.g. “DAT 5”.` });
      else if (value < WORD_MIN || value > WORD_MAX) errors.push({ line: r.line, message: `${value} is too big for one memory location (${WORD_MIN} to ${WORD_MAX}).` });
      else memory[address] = value;
      return;
    }
    if (!MNEMONICS.includes(r.op as Mnemonic)) {
      errors.push({ line: r.line, message: `“${r.op}” isn't in this CPU's instruction set.` });
      return;
    }
    const m = r.op as Mnemonic;
    kinds[address] = 'code';
    if (!TAKES_ADDRESS.has(m)) {
      if (r.arg !== undefined) errors.push({ line: r.line, message: `${m} doesn't take an address.` });
      memory[address] = encode(m);
      return;
    }
    if (r.arg === undefined) {
      errors.push({ line: r.line, message: `${m} needs an address or a label, e.g. “${m} 20”.` });
      return;
    }
    let operand: number;
    if (/^\d+$/.test(r.arg)) operand = Number(r.arg);
    else if (r.arg.toUpperCase() in labels) operand = labels[r.arg.toUpperCase()] as number;
    else {
      errors.push({ line: r.line, message: `There is no label called ${r.arg}.` });
      return;
    }
    if (operand >= MEMORY_SIZE) {
      errors.push({ line: r.line, message: `Address ${operand} doesn't exist: memory goes from 0 to ${MEMORY_SIZE - 1}.` });
      return;
    }
    memory[address] = encode(m, operand);
  });

  return errors.length ? { ok: false, errors: errors.sort((a, b) => a.line - b.line) } : { ok: true, program: { memory, kinds, labels, lineOf } };
}
