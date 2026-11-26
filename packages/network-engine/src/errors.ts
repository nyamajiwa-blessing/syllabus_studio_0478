/**
 * Errors in transmission (syllabus 2.2.1) and how they are detected (2.2.2):
 * parity checks, parity blocks, checksums and echo checks.
 */
import type { Rng } from '@ss/question-engine';

export type Bit = 0 | 1;

/** 7-bit ASCII code of a character, as bits (most significant first). */
export function charBits(ch: string, width = 7): Bit[] {
  const code = (ch.codePointAt(0) ?? 0) & (2 ** width - 1);
  return code
    .toString(2)
    .padStart(width, '0')
    .split('')
    .map((b) => (b === '1' ? 1 : 0));
}

export const bitsToString = (bits: readonly Bit[]): string => bits.join('');
export const bitsFrom = (s: string): Bit[] => s.split('').map((c) => (c === '1' ? 1 : 0));
export const toByte = (bits: readonly Bit[]): number => parseInt(bitsToString(bits), 2);

// ---- interference (2.2.1) --------------------------------------------------------------------------

export type ErrorKind = 'loss' | 'gain' | 'change';

export const ERROR_NAMES: Record<ErrorKind, string> = { loss: 'Data loss', gain: 'Data gain', change: 'Data change' };

export interface Interference {
  kind: ErrorKind;
  received: Bit[];
  /** For loss: positions (in the sent data) that went missing. For gain: positions (in the received data) that were added. For change: positions that flipped. */
  positions: number[];
}

/** Interfere with some bits: lose some, add some, or flip some. */
export function interfere(bits: readonly Bit[], kind: ErrorKind, rng: Rng, count = 1): Interference {
  const received = [...bits];
  const positions: number[] = [];
  for (let k = 0; k < count; k++) {
    if (kind === 'loss') {
      if (received.length === 0) break;
      const i = rng.int(0, received.length - 1);
      received.splice(i, 1);
      positions.push(i);
    } else if (kind === 'gain') {
      const i = rng.int(0, received.length);
      received.splice(i, 0, rng.pick([0, 1] as const));
      positions.push(i);
    } else {
      let i = rng.int(0, received.length - 1);
      while (positions.includes(i) && positions.length < received.length) i = (i + 1) % received.length;
      received[i] = received[i] === 1 ? 0 : 1;
      positions.push(i);
    }
  }
  return { kind, received, positions: kind === 'loss' ? positions : positions.sort((a, b) => a - b) };
}

/** Which kind of error turned `sent` into `received`, judged by length and content. */
export function classifyError(sent: readonly Bit[], received: readonly Bit[]): ErrorKind | 'none' {
  if (received.length < sent.length) return 'loss';
  if (received.length > sent.length) return 'gain';
  return sent.every((b, i) => b === received[i]) ? 'none' : 'change';
}

// ---- parity (2.2.2) ------------------------------------------------------------------------------------

export type Parity = 'even' | 'odd';

const ones = (bits: readonly Bit[]) => bits.reduce<number>((n, b) => n + b, 0);

/** The parity bit for some data bits: makes the number of 1s even (or odd). */
export function parityBit(data: readonly Bit[], parity: Parity): Bit {
  const odd = ones(data) % 2 === 1;
  return (parity === 'even' ? odd : !odd) ? 1 : 0;
}

/** A byte made of a parity bit (the left-most bit) and 7 data bits. */
export function withParity(data: readonly Bit[], parity: Parity): Bit[] {
  return [parityBit(data, parity), ...data];
}

/** Does a byte (parity bit included) pass the parity check? */
export function passesParity(byte: readonly Bit[], parity: Parity): boolean {
  return ones(byte) % 2 === (parity === 'even' ? 0 : 1);
}

export interface ParityBlock {
  parity: Parity;
  /** Each data byte: parity bit first, then 7 data bits. */
  rows: Bit[][];
  /** The parity byte: one parity bit for each column. */
  parityByte: Bit[];
}

/** Build a parity block: a parity bit on each byte, and a parity byte for the columns. */
export function parityBlock(dataBytes: readonly (readonly Bit[])[], parity: Parity): ParityBlock {
  const rows = dataBytes.map((d) => withParity(d, parity));
  const width = rows[0]?.length ?? 8;
  const parityByte = Array.from({ length: width }, (_, c) => parityBit(rows.map((r) => r[c] as Bit), parity));
  return { parity, rows, parityByte };
}

export interface BlockCheck {
  /** Rows (data bytes) whose parity is wrong. */
  badRows: number[];
  /** Columns whose parity (including the parity byte) is wrong. */
  badColumns: number[];
  /** The bit that changed, if one row and one column fail. */
  located: { row: number; column: number } | null;
}

export function checkBlock(block: ParityBlock): BlockCheck {
  const badRows = block.rows.flatMap((r, i) => (passesParity(r, block.parity) ? [] : [i]));
  const width = block.parityByte.length;
  const badColumns = Array.from({ length: width }, (_, c) => c).filter((c) => !passesParity([...block.rows.map((r) => r[c] as Bit), block.parityByte[c] as Bit], block.parity));
  const located = badRows.length === 1 && badColumns.length === 1 ? { row: badRows[0] as number, column: badColumns[0] as number } : null;
  return { badRows, badColumns, located };
}

export function flipBit(block: ParityBlock, row: number, column: number): ParityBlock {
  return { ...block, rows: block.rows.map((r, i) => (i === row ? r.map((b, c) => (c === column ? ((1 - b) as Bit) : b)) : r)) };
}

// ---- checksums (2.2.2) ------------------------------------------------------------------------------

export interface ChecksumMethod {
  id: string;
  name: string;
  /** How an exam question might describe it. */
  description: string;
  compute(bytes: readonly number[]): number;
  /** The working, step by step. */
  working(bytes: readonly number[]): string[];
}

function sumOf(bytes: readonly number[]): number {
  return bytes.reduce((a, b) => a + b, 0);
}

function modMethod(id: string, name: string, m: number, description: string): ChecksumMethod {
  return {
    id,
    name,
    description,
    compute: (bytes) => sumOf(bytes) % m,
    working: (bytes) => {
      const total = sumOf(bytes);
      return [`Add the bytes: ${bytes.join(' + ')} = ${total}`, total < m ? `${total} is less than ${m}, so the checksum is ${total}.` : `${total} ÷ ${m} = ${Math.floor(total / m)} remainder ${total % m}, so the checksum is ${total % m}.`];
    },
  };
}

export const CHECKSUM_METHODS: readonly ChecksumMethod[] = [
  modMethod('mod256', 'Sum, remainder after dividing by 256', 256, 'Add up the denary values of all the bytes. Divide the total by 256; the remainder is the checksum.'),
  modMethod('mod255', 'Sum, remainder after dividing by 255', 255, 'Add up the denary values of all the bytes. Divide the total by 255; the remainder is the checksum.'),
  {
    id: 'subtract255',
    name: 'Sum, subtract 255 until 255 or less',
    description: 'Add up the denary values of all the bytes. If the total is more than 255, subtract 255 until it is 255 or less; this is the checksum.',
    compute: (bytes) => {
      let t = sumOf(bytes);
      while (t > 255) t -= 255;
      return t;
    },
    working: (bytes) => {
      const total = sumOf(bytes);
      const steps = [`Add the bytes: ${bytes.join(' + ')} = ${total}`];
      let t = total;
      while (t > 255) {
        steps.push(`${t} − 255 = ${t - 255}`);
        t -= 255;
      }
      steps.push(`The checksum is ${t}.`);
      return steps;
    },
  },
];

export function findChecksumMethod(id: string): ChecksumMethod {
  return CHECKSUM_METHODS.find((m) => m.id === id) ?? (CHECKSUM_METHODS[0] as ChecksumMethod);
}

export function textBytes(text: string): number[] {
  return [...text].map((c) => (c.codePointAt(0) ?? 0) & 255);
}

// ---- echo check (2.2.2) --------------------------------------------------------------------------

export interface EchoResult {
  sent: string;
  /** What the receiver got. */
  received: string;
  /** What came back to the sender. */
  echoed: string;
  /** The sender's conclusion. */
  errorDetected: boolean;
  /** Was the data the receiver got actually correct? */
  receiverCorrect: boolean;
  explanation: string;
}

function corruptText(text: string, rng: Rng): string {
  if (!text) return text;
  const i = rng.int(0, text.length - 1);
  const code = (text.codePointAt(i) ?? 65) ^ (1 << rng.int(0, 5));
  return text.slice(0, i) + String.fromCharCode(code) + text.slice(i + 1);
}

/** Send data, have the receiver send it back, and compare. */
export function echoCheck(sent: string, errorThere: boolean, errorBack: boolean, rng: Rng): EchoResult {
  const received = errorThere ? corruptText(sent, rng) : sent;
  const echoed = errorBack ? corruptText(received, rng) : received;
  const errorDetected = echoed !== sent;
  const receiverCorrect = received === sent;
  let explanation: string;
  if (!errorDetected) explanation = receiverCorrect ? 'The data sent back matches the original, so the sender knows it arrived correctly.' : 'The data sent back matches the original by coincidence: two errors cancelled out.';
  else if (receiverCorrect) explanation = 'The data sent back doesn’t match, so the sender assumes there was an error and sends the data again. In fact, the receiver had the correct data: the error happened on the way back. The echo check can’t tell which journey the error happened on.';
  else explanation = 'The data sent back doesn’t match the original, so the sender knows there was an error and sends the data again.';
  return { sent, received, echoed, errorDetected, receiverCorrect, explanation };
}
