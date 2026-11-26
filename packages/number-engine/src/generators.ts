import { createRng, type Difficulty, type Generator, type MarkResult, type PartFeedback, type Question } from '@ss/question-engine';
import { addBinary, logicalShift, type Direction } from './arithmetic';
import {
  divisionSteps,
  hexTerms,
  nibbleSteps,
  parseBinary,
  parseDenary,
  parseHex,
  placeValues,
  subtractionSteps,
  toBinary,
  toHex,
} from './convert';
import { denaryToTwosSteps, fromTwos, toTwos, twosPlaceValues } from './twos';

type Kind = 'denary' | 'binary' | 'hex';

const NAMES: Record<Kind, string> = { denary: 'denary', binary: 'binary', hex: 'hexadecimal' };

function range(difficulty: Difficulty): { bits: number; min: number; max: number } {
  if (difficulty === 1) return { bits: 8, min: 1, max: 63 };
  if (difficulty === 2) return { bits: 8, min: 64, max: 255 };
  return { bits: 16, min: 256, max: 65535 };
}

function show(kind: Kind, value: number, bits: number): string {
  if (kind === 'denary') return String(value);
  if (kind === 'binary') return toBinary(value, bits);
  return toHex(value, bits / 4);
}

/** Mark one answer box that should hold `value` written in `kind`. */
function markValue(partId: string, response: string, kind: Kind, value: number, bits: number, label = 'Answer'): PartFeedback {
  const fail = (message: string): PartFeedback => ({ partId, awarded: 0, max: 1, message });
  const ok: PartFeedback = { partId, awarded: 1, max: 1, message: `${label}: correct.` };
  if (!response.trim()) return fail(`${label}: no answer given.`);
  if (kind === 'binary') {
    const b = parseBinary(response);
    if (!b) return fail(`${label}: binary uses only the digits 0 and 1.`);
    if (b.bits.length === bits && b.value === value) return ok;
    if (b.value === value) return fail(`${label}: right value, but write all ${bits} bits: ${toBinary(value, bits)}.`);
    return fail(`${label}: ${b.bits} is ${b.value} in denary, not ${value}.`);
  }
  if (kind === 'hex') {
    const h = parseHex(response);
    if (h === null) return fail(`${label}: hexadecimal uses the digits 0–9 and the letters A–F.`);
    return h === value ? ok : fail(`${label}: ${response.trim().toUpperCase()} is ${h} in denary, not ${value}.`);
  }
  const d = parseDenary(response);
  if (d === null) return fail(`${label}: write a whole number in denary.`);
  return d === value ? ok : fail(`${label}: not quite; the answer is ${value}.`);
}

const result = (parts: PartFeedback[]): MarkResult => ({
  score: parts.reduce((s, p) => s + p.awarded, 0),
  maxScore: parts.reduce((s, p) => s + p.max, 0),
  perPartFeedback: parts,
});

// ---- conversions (1.1.2) -----------------------------------------------------------------

export interface ConversionExpected {
  value: number;
  bits: number;
  to: Kind;
}

function working(from: Kind, to: Kind, value: number, bits: number): string[] {
  const bin = toBinary(value, bits);
  const hex = toHex(value, bits / 4);
  const pvs = placeValues(bits);
  const binaryTerms = () => {
    const used = pvs.filter((_, i) => bin[i] === '1');
    return `Add the place values that have a 1 under them: ${used.join(' + ')} = ${value}.`;
  };
  if (from === 'denary' && to === 'binary') {
    return [
      `Write the ${bits}-bit place values: ${pvs.join(' ')}.`,
      ...subtractionSteps(value, bits)
        .filter((s) => s.bit === 1)
        .map((s) => `${s.placeValue} fits: write 1 under ${s.placeValue}, leaving ${s.remaining}.`),
      'Write 0 under every other place value.',
      `Answer: ${bin}.`,
    ];
  }
  if (from === 'binary' && to === 'denary') {
    return [`Write the place values above the bits: ${pvs.join(' ')}.`, binaryTerms(), `Answer: ${value}.`];
  }
  if (from === 'denary' && to === 'hex') {
    const steps = divisionSteps(value, 16);
    return [
      'Divide by 16 repeatedly, keeping each remainder (10–15 are A–F).',
      ...steps.map((s) => `${s.dividend} ÷ 16 = ${s.quotient} remainder ${s.remainder}${s.remainder > 9 ? ` (${toHex(s.remainder)})` : ''}.`),
      `Read the remainders from the bottom up: ${toHex(value)}.`,
      `(Or convert to binary, ${bin}, and turn each group of 4 bits into one hex digit.)`,
    ];
  }
  if (from === 'hex' && to === 'denary') {
    const terms = hexTerms(hex.replace(/^0+(?=.)/, ''));
    return [
      'Multiply each digit by its place value (… 256, 16, 1). A = 10, B = 11, … F = 15.',
      ...terms.map((t) => `${t.digit} × ${t.placeValue} = ${t.product}`),
      `Add them: ${terms.map((t) => t.product).join(' + ')} = ${value}.`,
    ];
  }
  if (from === 'binary' && to === 'hex') {
    const steps = nibbleSteps(bin);
    return [
      `Split the binary into groups of 4 bits (nibbles), from the right: ${steps.map((s) => s.nibble).join(' ')}.`,
      ...steps.map((s) => `${s.nibble} = ${s.value} = ${s.hex}`),
      `Answer: ${steps.map((s) => s.hex).join('')}.`,
    ];
  }
  // hex → binary
  const steps = nibbleSteps(bin);
  return [
    'Write each hex digit as 4 bits (8 4 2 1).',
    ...steps.map((s) => `${s.hex} = ${s.value} = ${s.nibble}`),
    `Put the nibbles together: ${bin}.`,
  ];
}

function prompt(from: Kind, to: Kind, value: number, bits: number): string {
  const given = show(from, value, bits);
  const target = to === 'binary' ? `${bits}-bit binary` : NAMES[to];
  const source = from === 'binary' ? `the ${bits}-bit binary number` : `the ${NAMES[from]} number`;
  return `Convert ${source} ${given} into ${target}.`;
}

const HINTS: Record<Kind, string[]> = {
  binary: ['Start with the place values 128 64 32 16 8 4 2 1 (and 32768 … 256 for 16 bits).', 'Each hex digit is exactly 4 bits.'],
  denary: ['Add up the place values that have a 1 under them.', 'For hex, multiply each digit by 16 to the power of its position.'],
  hex: ['Split the binary into groups of 4 bits, starting from the right.', 'Or divide the denary number by 16 and keep the remainders.'],
};

function conversion(from: Kind, to: Kind): Generator<ConversionExpected, string> {
  return {
    id: `numbers.${from}-to-${to}`,
    title: `${NAMES[from][0]?.toUpperCase()}${NAMES[from].slice(1)} to ${NAMES[to]}`,
    syllabusRefs: ['1.1.2'],
    generate(seed, difficulty): Question<ConversionExpected> {
      const rng = createRng(seed);
      const { bits, min, max } = range(difficulty);
      const value = rng.int(min, max);
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '1.1.2',
        prompt: prompt(from, to, value, bits),
        inputs: { value, bits },
        expected: { value, bits, to },
        markScheme: [{ id: 'answer', description: show(to, value, bits), marks: 1 }],
        hints: HINTS[to],
        workedSolution: working(from, to, value, bits),
      };
    },
    mark(response, e) {
      return result([markValue('answer', response, e.to, e.value, e.bits)]);
    },
  };
}

// ---- binary addition (1.1.4) -------------------------------------------------------------

export interface AdditionExpected {
  sum: string;
  overflow: boolean;
}

export const binaryAddition: Generator<AdditionExpected, Record<string, string>> = {
  id: 'numbers.binary-addition',
  title: 'Adding 8-bit binary numbers',
  syllabusRefs: ['1.1.4'],
  generate(seed, difficulty) {
    const rng = createRng(seed);
    let a: number;
    let b: number;
    if (difficulty === 1) {
      a = rng.int(1, 100);
      b = rng.int(1, 100);
    } else if (difficulty === 2) {
      a = rng.int(60, 190);
      b = rng.int(10, 255 - a);
    } else {
      a = rng.int(100, 255);
      b = rng.next() < 0.6 ? rng.int(256 - a, 255) : rng.int(1, Math.max(1, 255 - a));
    }
    const r = addBinary(toBinary(a, 8), toBinary(b, 8));
    const work = r.columns.map(
      (c, i) =>
        `Column ${i + 1} (${c.placeValue}): ${c.a} + ${c.b}${c.carryIn ? ' + carry 1' : ''} = ${c.total} → write ${c.bit}${c.carryOut ? ', carry 1' : ''}.`,
    );
    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: '1.1.4',
      prompt: 'Add these two 8-bit binary numbers. Give the 8-bit result, and say whether overflow has occurred.',
      display: `  ${r.a}\n+ ${r.b}`,
      parts: [
        { id: 'sum', label: '8-bit result', kind: 'text' },
        { id: 'overflow', label: 'Has overflow occurred?', kind: 'choice', options: ['Yes', 'No'] },
      ],
      inputs: { a: r.a, b: r.b },
      expected: { sum: r.sum, overflow: r.overflow },
      markScheme: [
        { id: 'sum', description: r.sum, marks: 1 },
        { id: 'overflow', description: r.overflow ? 'Yes' : 'No', marks: 1 },
      ],
      hints: [
        'Work from the right. 0 + 0 = 0, 0 + 1 = 1, 1 + 1 = 0 carry 1, 1 + 1 + 1 = 1 carry 1.',
        'Overflow happens when a 1 is carried out of the leftmost column: the answer is bigger than 255.',
      ],
      workedSolution: [
        ...work,
        `Result (8 bits): ${r.sum}.`,
        r.overflow
          ? `A 1 is carried out of the last column, so overflow has occurred: ${a} + ${b} = ${r.trueSum}, which is more than 255, the largest 8-bit value. The 9th bit is lost.`
          : `Nothing is carried out of the last column, so there is no overflow: ${a} + ${b} = ${r.trueSum}.`,
      ],
    };
  },
  mark(response, e) {
    const sum = markValue('sum', response.sum ?? '', 'binary', parseInt(e.sum, 2), 8, 'Result');
    const said = (response.overflow ?? '').trim().toLowerCase();
    const overflow: PartFeedback = !said
      ? { partId: 'overflow', awarded: 0, max: 1, message: 'Overflow: no answer given.' }
      : (said === 'yes') === e.overflow
        ? { partId: 'overflow', awarded: 1, max: 1, message: 'Overflow: correct.' }
        : {
            partId: 'overflow',
            awarded: 0,
            max: 1,
            message: e.overflow
              ? 'Overflow: yes, it has. A 1 is carried out of the leftmost column, so the answer needs more than 8 bits.'
              : 'Overflow: no. Nothing is carried out of the leftmost column, so the answer fits in 8 bits.',
          };
    return result([sum, overflow]);
  },
};

// ---- logical shifts (1.1.5) ---------------------------------------------------------------

export interface ShiftExpected {
  result: string;
  value: number;
}

export const logicalShiftQuestion: Generator<ShiftExpected, Record<string, string>> = {
  id: 'numbers.logical-shift',
  title: 'Logical shifts',
  syllabusRefs: ['1.1.5'],
  generate(seed, difficulty) {
    const rng = createRng(seed);
    const direction: Direction = rng.next() < 0.5 ? 'left' : 'right';
    const places = difficulty === 1 ? 1 : rng.int(2, 3);
    const span = 2 ** places;
    let value: number;
    if (difficulty < 3) {
      // No 1s are lost: the result is exactly × or ÷ 2^places.
      value = direction === 'left' ? rng.int(1, Math.floor(255 / span)) : rng.int(1, Math.floor(255 / span)) * span;
    } else {
      // At least one 1 is shifted out.
      do value = rng.int(1, 255);
      while (logicalShift(toBinary(value, 8), direction, places).accurate);
    }
    const s = logicalShift(toBinary(value, 8), direction, places);
    const op = direction === 'left' ? `× ${s.factor}` : `÷ ${s.factor}`;
    const effect = s.accurate
      ? `Shifting ${direction} ${places} place${places > 1 ? 's' : ''} ${direction === 'left' ? 'multiplies' : 'divides'} by 2${places > 1 ? `^${places}` : ''} = ${s.factor}: ${value} ${op} = ${s.actual}.`
      : direction === 'left'
        ? `A 1 was shifted out of the register, so the result is not ${value} × ${s.factor} = ${s.exact}: that doesn't fit in 8 bits.`
        : `A 1 was shifted out, so the result is not exactly ${value} ÷ ${s.factor} = ${s.exact}; the remainder is lost and you get ${s.actual}.`;
    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: '1.1.5',
      prompt: `Perform a logical ${direction} shift of ${places} place${places > 1 ? 's' : ''} on the 8-bit binary number ${s.input}. Give the result in binary and in denary.`,
      parts: [
        { id: 'result', label: 'Result (8-bit binary)', kind: 'text' },
        { id: 'value', label: 'Result in denary', kind: 'text' },
      ],
      inputs: { bits: s.input, direction, places },
      expected: { result: s.result, value: s.actual },
      markScheme: [
        { id: 'result', description: s.result, marks: 1 },
        { id: 'value', description: String(s.actual), marks: 1 },
      ],
      hints: [
        `Move every bit ${places} place${places > 1 ? 's' : ''} to the ${direction}. Bits that move off the end are lost.`,
        `Fill the empty place${places > 1 ? 's' : ''} on the ${direction === 'left' ? 'right' : 'left'} with 0.`,
      ],
      workedSolution: [
        `Start: ${s.input} (${value}).`,
        ...s.steps.map((st, i) => `After shift ${i + 1}: ${st}`),
        `Bits lost off the ${direction === 'left' ? 'left' : 'right'}: ${s.lost}.`,
        `Result: ${s.result} = ${s.actual}.`,
        effect,
      ],
    };
  },
  mark(response, e) {
    return result([
      markValue('result', response.result ?? '', 'binary', parseInt(e.result, 2), 8, 'Binary result'),
      markValue('value', response.value ?? '', 'denary', e.value, 8, 'Denary value'),
    ]);
  },
};

// ---- two's complement (1.1.6) -------------------------------------------------------------

export interface TwosExpected {
  value: number;
  bits: string;
}

function twosValue(rng: ReturnType<typeof createRng>, difficulty: Difficulty): number {
  if (difficulty === 1) return -rng.int(1, 30);
  if (difficulty === 2) return -rng.int(31, 127);
  return rng.next() < 0.25 ? rng.int(1, 127) : rng.pick([-128, -rng.int(1, 127), -rng.int(64, 127)]);
}

function twosCheck(bits: string): string {
  const pvs = twosPlaceValues(8);
  const terms = pvs.filter((_, i) => bits[i] === '1');
  return `Check with the place values -128 64 32 16 8 4 2 1: ${terms.join(' + ').replace(/\+ -/g, '- ')} = ${fromTwos(bits)}.`;
}

export const denaryToTwos: Generator<TwosExpected, string> = {
  id: 'numbers.denary-to-twos',
  title: "Denary to two's complement",
  syllabusRefs: ['1.1.6'],
  generate(seed, difficulty) {
    const value = twosValue(createRng(seed), difficulty);
    const s = denaryToTwosSteps(value);
    const work =
      s.negation === null
        ? [`${value} is positive, so write it in binary as normal: ${s.result}. The leftmost bit is 0.`]
        : [
            `Write ${-value} in 8-bit binary: ${s.positive}.`,
            `Flip every bit: ${s.negation.flipped}.`,
            `Add 1: ${s.negation.flipped} + 1 = ${s.result}.`,
          ];
    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: '1.1.6',
      prompt: `Write the denary number ${value} as an 8-bit two's complement binary integer.`,
      inputs: { value },
      expected: { value, bits: s.result },
      markScheme: [{ id: 'answer', description: s.result, marks: 1 }],
      hints: ['For a negative number: write the positive number in binary, flip every bit, then add 1.', 'The leftmost bit is worth -128.'],
      workedSolution: [...work, twosCheck(s.result)],
    };
  },
  mark(response, e) {
    const b = parseBinary(response);
    if (b && b.bits.length === 8 && b.bits !== e.bits && fromTwos(b.bits) === -e.value) {
      return result([{ partId: 'answer', awarded: 0, max: 1, message: `That is ${-e.value}. Remember to make it negative: flip the bits and add 1.` }]);
    }
    return result([markValue('answer', response, 'binary', parseInt(e.bits, 2), 8)]);
  },
};

export const twosToDenary: Generator<TwosExpected, string> = {
  id: 'numbers.twos-to-denary',
  title: "Two's complement to denary",
  syllabusRefs: ['1.1.6'],
  generate(seed, difficulty) {
    const value = twosValue(createRng(seed), difficulty);
    const bits = toTwos(value);
    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: '1.1.6',
      prompt: `The 8-bit binary number ${bits} is a two's complement integer. Convert it to denary.`,
      inputs: { bits },
      expected: { value, bits },
      markScheme: [{ id: 'answer', description: String(value), marks: 1 }],
      hints: ['The leftmost bit is worth -128; the others are 64 32 16 8 4 2 1.', 'If the leftmost bit is 1 the number is negative.'],
      workedSolution: [
        bits[0] === '1' ? 'The leftmost bit is 1, so the number is negative.' : 'The leftmost bit is 0, so the number is positive.',
        twosCheck(bits),
        `Answer: ${value}.`,
      ],
    };
  },
  mark(response, e) {
    const d = parseDenary(response);
    if (d !== null && d !== e.value && d === parseInt(e.bits, 2)) {
      return result([{ partId: 'answer', awarded: 0, max: 1, message: `${d} reads it as unsigned binary. In two's complement the leftmost bit is worth -128.` }]);
    }
    return result([markValue('answer', response, 'denary', e.value, 8)]);
  },
};

export const CONVERSIONS = [
  conversion('denary', 'binary'),
  conversion('binary', 'denary'),
  conversion('denary', 'hex'),
  conversion('hex', 'denary'),
  conversion('binary', 'hex'),
  conversion('hex', 'binary'),
];

/** Every M4 question generator, in syllabus order. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const NUMBER_GENERATORS: Generator<any, any>[] = [...CONVERSIONS, binaryAddition, logicalShiftQuestion, denaryToTwos, twosToDenary];
