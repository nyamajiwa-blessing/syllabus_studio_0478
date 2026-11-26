import { createRng, type Difficulty, type Generator, type MarkResult, type PartFeedback, type Rng } from '@ss/question-engine';
import { colourCount, imageFileSize } from './image';
import { encodeText } from './rle';
import { soundFileSize, type SizeWorking } from './sound';
import { bitsIn, convertBits, fmt, parseNumber, sameNumber, type SizeUnit } from './units';

// ---- multiple choice ---------------------------------------------------------------------------

interface ChoiceItem {
  ref: string;
  prompt: string;
  answer: string;
  wrong: string[];
  why: string;
}

function choiceGenerator(id: string, title: string, refs: string[], pick: (rng: Rng, difficulty: Difficulty) => ChoiceItem): Generator<{ answer: string; why: string }, Record<string, string>> {
  return {
    id,
    title,
    syllabusRefs: refs,
    generate(seed, difficulty) {
      const rng = createRng(seed);
      const item = pick(rng, difficulty);
      return {
        generatorId: id,
        seed,
        difficulty,
        syllabusRef: item.ref,
        prompt: item.prompt,
        parts: [{ id: 'answer', label: 'Answer', kind: 'choice', options: rng.shuffle([item.answer, ...item.wrong]) }],
        inputs: {},
        expected: { answer: item.answer, why: item.why },
        markScheme: [{ id: 'answer', description: item.answer, marks: 1 }],
        hints: [],
        workedSolution: [item.why],
      };
    },
    mark(r, e) {
      const ok = r.answer === e.answer;
      return { score: ok ? 1 : 0, maxScore: 1, perPartFeedback: [{ partId: 'answer', awarded: ok ? 1 : 0, max: 1, message: `${ok ? 'Correct. ' : `The answer is: ${e.answer}. `}${e.why}` }] };
    },
  };
}

/** One-number questions, marked with sameNumber. */
interface NumberItem {
  ref: string;
  prompt: string;
  label: string;
  answer: number;
  why: string[];
}

function numberGenerator(id: string, title: string, refs: string[], pick: (rng: Rng, difficulty: Difficulty) => NumberItem): Generator<{ answer: number; why: string[] }, Record<string, string>> {
  return {
    id,
    title,
    syllabusRefs: refs,
    generate(seed, difficulty) {
      const item = pick(createRng(seed), difficulty);
      return {
        generatorId: id,
        seed,
        difficulty,
        syllabusRef: item.ref,
        prompt: item.prompt,
        parts: [{ id: 'answer', label: item.label, kind: 'text' }],
        inputs: {},
        expected: { answer: item.answer, why: item.why },
        markScheme: [{ id: 'answer', description: String(item.answer), marks: 1 }],
        hints: [item.why[0] as string],
        workedSolution: item.why,
      };
    },
    mark(r, e) {
      const ok = sameNumber(r.answer ?? '', e.answer);
      return { score: ok ? 1 : 0, maxScore: 1, perPartFeedback: [{ partId: 'answer', awarded: ok ? 1 : 0, max: 1, message: ok ? 'Correct.' : `The answer is ${fmt(e.answer)}. ${e.why.join(' ')}` }] };
    },
  };
}

// ---- file size calculations (1.3.2) -------------------------------------------------------------

interface SizeExpected {
  bits: number;
  unit: SizeUnit;
  value: number;
  working: string[];
}

const UNIT_HINT = 'Give your answer to 2 decimal places where needed.';

function sizeWorkingLines(w: SizeWorking): string[] {
  return [w.multiply, ...w.conversion.steps];
}

/** Two marks, as in a mark scheme: one for the size in bits, one for converting to the unit (follow-through allowed). */
function markSize(r: Record<string, string>, e: SizeExpected): MarkResult {
  const givenBits = parseNumber(r.bits ?? '');
  const bitsOk = givenBits !== null && givenBits === e.bits;
  const sizeOk = sameNumber(r.size ?? '', e.value);
  // Follow-through: a wrong number of bits, converted correctly.
  const followThrough = !sizeOk && givenBits !== null && !bitsOk && sameNumber(r.size ?? '', givenBits / bitsIn(e.unit));
  const feedback: PartFeedback[] = [
    { partId: 'bits', awarded: bitsOk ? 1 : 0, max: 1, message: bitsOk ? 'Correct.' : `The size is ${fmt(e.bits)} bits. ${e.working[0]}` },
    {
      partId: 'size',
      awarded: sizeOk || followThrough ? 1 : 0,
      max: 1,
      message: sizeOk ? 'Correct.' : followThrough ? `Your conversion is right for your number of bits, so this mark is given (follow-through). The answer is ${fmt(e.value)} ${e.unit}.` : `${fmt(e.value)} ${e.unit}: ${e.working.slice(1).join('; ')}.`,
    },
  ];
  return { score: feedback.reduce((n, f) => n + f.awarded, 0), maxScore: 2, perPartFeedback: feedback };
}

function exactish(v: number): boolean {
  return Math.abs(v * 100 - Math.round(v * 100)) < 1e-9;
}

/** Pick parameters, preferring ones whose answer has at most 2 decimal places. */
function pickExact<T>(make: () => T, value: (t: T) => number): T {
  let last = make();
  for (let i = 0; i < 200 && !exactish(value(last)); i++) last = make();
  return last;
}

const soundSize: Generator<SizeExpected, Record<string, string>> = {
  id: 'media.sound-size',
  title: 'Sound file size',
  syllabusRefs: ['1.3.2'],
  generate(seed, difficulty) {
    const rng = createRng(seed);
    const unit: SizeUnit = difficulty === 1 ? rng.pick(['byte', 'KiB'] as const) : difficulty === 2 ? rng.pick(['KiB', 'MiB'] as const) : 'MiB';
    const p = pickExact(
      () => ({
        rate: rng.pick(difficulty === 1 ? [8000, 16000, 32000] : [8000, 11025, 16000, 22050, 32000, 44100, 48000]),
        bits: rng.pick(difficulty === 1 ? [8, 16] : [8, 16, 24]),
        seconds: difficulty === 3 ? rng.int(1, 6) * 30 : rng.int(1, difficulty === 1 ? 10 : 60),
      }),
      (q) => convertBits(q.rate * q.bits * q.seconds, unit).value,
    );
    const w = soundFileSize(p.rate, p.bits, p.seconds, unit);
    const length = p.seconds >= 60 && p.seconds % 60 === 0 ? `${p.seconds / 60} minute${p.seconds === 60 ? '' : 's'}` : p.seconds >= 60 ? `${Math.floor(p.seconds / 60)} minutes ${p.seconds % 60} seconds` : `${p.seconds} second${p.seconds === 1 ? '' : 's'}`;
    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: '1.3.2',
      prompt: `A sound is recorded for ${length} with a sample rate of ${fmt(p.rate)} Hz and a sample resolution of ${p.bits} bits.\nCalculate the file size. Show the size in bits, then in ${unit === 'byte' ? 'bytes' : unit}. ${UNIT_HINT}`,
      parts: [
        { id: 'bits', label: 'File size in bits', kind: 'text' },
        { id: 'size', label: `File size in ${unit === 'byte' ? 'bytes' : unit}`, kind: 'text' },
      ],
      inputs: {},
      expected: { bits: w.bits, unit, value: w.conversion.value, working: sizeWorkingLines(w) },
      markScheme: [
        { id: 'bits', description: `${fmt(w.bits)} bits`, marks: 1 },
        { id: 'size', description: `${fmt(w.conversion.value)} ${unit}`, marks: 1 },
      ],
      hints: ['File size (bits) = sample rate × sample resolution × length in seconds.', p.seconds >= 60 ? 'Change the length to seconds first.' : 'Divide by 8 for bytes, then by 1024 for each step up: KiB, MiB.'],
      workedSolution: sizeWorkingLines(w),
    };
  },
  mark: markSize,
};

const DIMENSIONS: [number, number][][] = [
  [
    [8, 8],
    [16, 16],
    [32, 32],
    [64, 48],
    [100, 80],
  ],
  [
    [128, 128],
    [320, 240],
    [640, 480],
    [800, 600],
    [256, 192],
  ],
  [
    [1024, 768],
    [1280, 720],
    [1920, 1080],
    [2048, 1536],
    [4096, 2160],
  ],
];

interface ImageReverseExpected {
  depth: number;
  colours: number;
  working: string[];
}

const imageSize: Generator<SizeExpected | ImageReverseExpected, Record<string, string>> = {
  id: 'media.image-size',
  title: 'Image file size',
  syllabusRefs: ['1.3.2', '1.2.3'],
  generate(seed, difficulty) {
    const rng = createRng(seed);
    const dims = DIMENSIONS[difficulty - 1] as [number, number][];
    if (difficulty === 3 && rng.next() < 0.4) {
      // Work backwards: find the colour depth from the file size.
      const [width, height] = rng.pick(DIMENSIONS[1] as [number, number][]);
      const depth = rng.pick([1, 2, 4, 8, 16, 24]);
      const bytes = (width * height * depth) / 8;
      const kib = bytes / 1024;
      const size = exactish(kib) ? `${fmt(kib)} KiB` : `${fmt(bytes)} bytes`;
      const working = [
        exactish(kib) ? `${fmt(kib)} KiB × 1024 = ${fmt(bytes)} bytes` : `${fmt(bytes)} bytes`,
        `${fmt(bytes)} bytes × 8 = ${fmt(bytes * 8)} bits`,
        `colour depth = bits ÷ (width × height) = ${fmt(bytes * 8)} ÷ (${width} × ${height}) = ${depth} bits`,
        `number of colours = 2^${depth} = ${fmt(colourCount(depth))}`,
      ];
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '1.3.2',
        prompt: `An uncompressed image is ${width} pixels wide and ${height} pixels high. Its file size is ${size}.\nWhat is its colour depth, and how many different colours can it use?`,
        parts: [
          { id: 'depth', label: 'Colour depth (bits)', kind: 'text' },
          { id: 'colours', label: 'Number of different colours', kind: 'text' },
        ],
        inputs: {},
        expected: { depth, colours: colourCount(depth), working },
        markScheme: [
          { id: 'depth', description: `${depth} bits`, marks: 1 },
          { id: 'colours', description: fmt(colourCount(depth)), marks: 1 },
        ],
        hints: ['Change the file size to bits, then divide by the number of pixels.', 'n bits can store 2ⁿ different colours.'],
        workedSolution: working,
      };
    }
    const unit: SizeUnit = difficulty === 1 ? rng.pick(['byte', 'KiB'] as const) : difficulty === 2 ? 'KiB' : rng.pick(['KiB', 'MiB'] as const);
    const p = pickExact(
      () => {
        const [width, height] = rng.pick(dims);
        return { width, height, depth: rng.pick(difficulty === 1 ? [1, 8, 24] : [1, 2, 4, 8, 16, 24]) };
      },
      (q) => convertBits(q.width * q.height * q.depth, unit).value,
    );
    const w = imageFileSize(p.width, p.height, p.depth, unit);
    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: '1.3.2',
      prompt: `An image is ${fmt(p.width)} pixels wide and ${fmt(p.height)} pixels high, with a colour depth of ${p.depth} bit${p.depth === 1 ? '' : 's'}.\nCalculate the file size. Show the size in bits, then in ${unit === 'byte' ? 'bytes' : unit}. ${UNIT_HINT}`,
      parts: [
        { id: 'bits', label: 'File size in bits', kind: 'text' },
        { id: 'size', label: `File size in ${unit === 'byte' ? 'bytes' : unit}`, kind: 'text' },
      ],
      inputs: {},
      expected: { bits: w.bits, unit, value: w.conversion.value, working: sizeWorkingLines(w) },
      markScheme: [
        { id: 'bits', description: `${fmt(w.bits)} bits`, marks: 1 },
        { id: 'size', description: `${fmt(w.conversion.value)} ${unit}`, marks: 1 },
      ],
      hints: ['File size (bits) = width × height × colour depth.', 'Divide by 8 for bytes, then by 1024 for each step up: KiB, MiB.'],
      workedSolution: sizeWorkingLines(w),
    };
  },
  mark(r, e) {
    if ('bits' in e) return markSize(r, e);
    const depthOk = sameNumber(r.depth ?? '', e.depth);
    const coloursOk = sameNumber(r.colours ?? '', e.colours);
    // Follow-through: 2^(their depth).
    const givenDepth = parseNumber(r.depth ?? '');
    const ft = !coloursOk && !depthOk && givenDepth !== null && Number.isInteger(givenDepth) && givenDepth < 40 && sameNumber(r.colours ?? '', 2 ** givenDepth);
    const feedback: PartFeedback[] = [
      { partId: 'depth', awarded: depthOk ? 1 : 0, max: 1, message: depthOk ? 'Correct.' : e.working.slice(0, 3).join('; ') + '.' },
      { partId: 'colours', awarded: coloursOk || ft ? 1 : 0, max: 1, message: coloursOk ? 'Correct.' : ft ? 'Right for your colour depth (follow-through).' : (e.working[3] as string) + '.' },
    ];
    return { score: feedback.reduce((n, f) => n + f.awarded, 0), maxScore: 2, perPartFeedback: feedback };
  },
};

// ---- units (1.3.1) ---------------------------------------------------------------------------------

const units = numberGenerator('media.units', 'Data storage units', ['1.3.1'], (rng, difficulty) => {
  const items: (() => NumberItem)[] = [
    () => ({ ref: '1.3.1', prompt: 'How many bits are in a nibble?', label: 'Bits', answer: 4, why: ['A nibble is 4 bits (half a byte).'] }),
    () => {
      const n = rng.int(2, 9);
      return { ref: '1.3.1', prompt: `How many bits are in ${n} bytes?`, label: 'Bits', answer: n * 8, why: [`1 byte = 8 bits, so ${n} × 8 = ${n * 8} bits.`] };
    },
    () => ({ ref: '1.3.1', prompt: 'How many bytes are in 1 KiB?', label: 'Bytes', answer: 1024, why: ['1 KiB = 1024 bytes.'] }),
    () => {
      const n = rng.int(2, 12);
      return { ref: '1.3.1', prompt: `How many KiB are in ${n} MiB?`, label: 'KiB', answer: n * 1024, why: [`1 MiB = 1024 KiB, so ${n} × 1024 = ${fmt(n * 1024)} KiB.`] };
    },
    () => {
      const n = rng.int(2, 8);
      return { ref: '1.3.1', prompt: `Convert ${fmt(n * 1024)} MiB to GiB.`, label: 'GiB', answer: n, why: [`1 GiB = 1024 MiB, so ${fmt(n * 1024)} ÷ 1024 = ${n} GiB.`] };
    },
    () => {
      const n = rng.pick([2, 3, 4, 5, 6]);
      return { ref: '1.3.1', prompt: `How many bytes are in ${n} KiB?`, label: 'Bytes', answer: n * 1024, why: [`1 KiB = 1024 bytes, so ${n} × 1024 = ${fmt(n * 1024)} bytes.`] };
    },
    () => {
      const n = rng.pick([1, 2, 3, 4]);
      return { ref: '1.3.1', prompt: `How many bits are in ${n} KiB?`, label: 'Bits', answer: n * 8192, why: [`${n} KiB × 1024 = ${fmt(n * 1024)} bytes.`, `${fmt(n * 1024)} bytes × 8 = ${fmt(n * 8192)} bits.`] };
    },
    () => {
      const n = rng.pick([1, 2, 3]);
      return { ref: '1.3.1', prompt: `How many MiB are in ${n} TiB?`, label: 'MiB', answer: n * 1024 * 1024, why: [`1 TiB = 1024 GiB and 1 GiB = 1024 MiB.`, `${n} × 1024 × 1024 = ${fmt(n * 1048576)} MiB.`] };
    },
  ];
  const pool = difficulty === 1 ? items.slice(0, 3) : difficulty === 2 ? items.slice(1, 6) : items.slice(4);
  return rng.pick(pool)();
});

const unitOrder = choiceGenerator('media.unit-order', 'Ordering units', ['1.3.1'], (rng) => {
  const kind = rng.pick(['largest', 'smallest', 'next'] as const);
  const all = ['bit', 'nibble', 'byte', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB'];
  const start = rng.int(0, all.length - 4);
  const options = all.slice(start, start + 4);
  if (kind === 'next') {
    const i = rng.int(0, all.length - 2);
    return { ref: '1.3.1', prompt: `Which unit comes straight after ${all[i]} in order of size?`, answer: all[i + 1] as string, wrong: rng.shuffle(all.filter((_, k) => k !== i + 1 && k !== i)).slice(0, 3), why: `In order: ${all.join(', ')}.` };
  }
  return {
    ref: '1.3.1',
    prompt: `Which of these is the ${kind}?`,
    answer: (kind === 'largest' ? options.at(-1) : options[0]) as string,
    wrong: kind === 'largest' ? options.slice(0, 3) : options.slice(1),
    why: `In order of size: ${all.join(', ')}.`,
  };
});

// ---- sound and image concepts (1.2.2, 1.2.3) ------------------------------------------------------

const SOUND_ITEMS: ChoiceItem[] = [
  { ref: '1.2.2', prompt: 'What is meant by sample rate?', answer: 'The number of samples taken each second', wrong: ['The number of bits used to store each sample', 'The length of the recording in seconds', 'The loudest sound that can be recorded'], why: 'Sample rate is the number of samples taken per second, measured in hertz (Hz).' },
  { ref: '1.2.2', prompt: 'What is meant by sample resolution?', answer: 'The number of bits used to store each sample', wrong: ['The number of samples taken each second', 'The number of seconds between samples', 'The amount of compression used'], why: 'Sample resolution (bit depth) is the number of bits used to store each sample.' },
  { ref: '1.2.2', prompt: 'How is a sound wave stored by a computer?', answer: 'The amplitude of the wave is measured at regular intervals, and each sample is stored as a binary number', wrong: ['The whole wave is stored as one binary number', 'The frequency of the sound is stored once', 'The sound is stored as a list of pixels'], why: 'The sound wave is sampled: its amplitude (height) is measured at set time intervals, and each measurement is stored in binary.' },
  { ref: '1.2.2', prompt: 'A sound is recorded again with a higher sample rate. What is the effect?', answer: 'The recording is closer to the original sound, and the file size increases', wrong: ['The recording is closer to the original sound, and the file size decreases', 'Each sample uses more bits', 'The sound becomes louder'], why: 'More samples are taken each second, so the wave is recorded more accurately, but there are more samples to store.' },
  { ref: '1.2.2', prompt: 'A sound is recorded again with a higher sample resolution. What is the effect?', answer: 'Each sample is stored more accurately, and the file size increases', wrong: ['More samples are taken each second', 'The file size decreases', 'The recording becomes longer'], why: 'Each sample uses more bits, so it can store more possible values (more accurate), but the file is larger.' },
];

const IMAGE_ITEMS: ChoiceItem[] = [
  { ref: '1.2.3', prompt: 'What is a pixel?', answer: 'The smallest element of an image: a single dot of one colour', wrong: ['A group of bits that stores a sound sample', 'The number of colours in an image', 'A unit of storage equal to 8 bits'], why: 'An image is made of pixels. Each pixel is one colour, stored as a binary number.' },
  { ref: '1.2.3', prompt: 'What is meant by the resolution of an image?', answer: 'The number of pixels in the image (width × height)', wrong: ['The number of bits used for each pixel', 'The number of colours in the image', 'The size of the screen it is shown on'], why: 'Resolution is the number of pixels wide and high, e.g. 1920 × 1080.' },
  { ref: '1.2.3', prompt: 'What is meant by colour depth?', answer: 'The number of bits used to represent the colour of each pixel', wrong: ['The number of pixels in the image', 'How bright the image is', 'The number of images in a file'], why: 'Colour depth is the number of bits per pixel. n bits give 2ⁿ possible colours.' },
  { ref: '1.2.3', prompt: 'The resolution of an image is increased. What is the effect?', answer: 'The image has more pixels, so it can show more detail, and the file size increases', wrong: ['Each pixel can be more colours', 'The file size decreases', 'The image has fewer pixels, so it loads faster'], why: 'More pixels means more detail, but each pixel must be stored, so the file is larger.' },
  { ref: '1.2.3', prompt: 'The colour depth of an image is increased. What is the effect?', answer: 'Each pixel can be one of more colours, so colours are more accurate, and the file size increases', wrong: ['The image has more pixels', 'The file size decreases', 'The image becomes sharper'], why: 'More bits per pixel means more possible colours, but more bits to store for every pixel.' },
];

const soundConcepts = choiceGenerator('media.sound', 'Representing sound', ['1.2.2'], (rng) => rng.pick(SOUND_ITEMS));
const imageConcepts = choiceGenerator('media.image', 'Representing images', ['1.2.3'], (rng) => rng.pick(IMAGE_ITEMS));

const levelsAndColours = numberGenerator('media.levels', 'Colours and sample values', ['1.2.2', '1.2.3'], (rng, difficulty) => {
  const n = rng.int(difficulty === 1 ? 1 : 3, difficulty === 1 ? 4 : difficulty === 2 ? 8 : 16);
  const kind = rng.pick(['colours', 'levels', 'bits-needed'] as const);
  if (kind === 'bits-needed' && difficulty > 1) {
    const colours = rng.int(5, 300);
    const bits = Math.ceil(Math.log2(colours));
    return {
      ref: '1.2.3',
      prompt: `An image needs to use ${colours} different colours. What is the smallest colour depth that can store this many colours?`,
      label: 'Colour depth (bits)',
      answer: bits,
      why: [`${bits - 1} bits give 2^${bits - 1} = ${2 ** (bits - 1)} colours: not enough.`, `${bits} bits give 2^${bits} = ${2 ** bits} colours: enough.`],
    };
  }
  if (kind === 'levels') {
    return { ref: '1.2.2', prompt: `A sound is sampled with a sample resolution of ${n} bits. How many different values can each sample have?`, label: 'Number of values', answer: 2 ** n, why: [`${n} bits can store 2^${n} = ${fmt(2 ** n)} different values.`] };
  }
  return { ref: '1.2.3', prompt: `An image has a colour depth of ${n} bits. How many different colours can each pixel be?`, label: 'Number of colours', answer: 2 ** n, why: [`${n} bits can store 2^${n} = ${fmt(2 ** n)} different colours.`] };
});

// ---- compression (1.3.3, 1.3.4) -----------------------------------------------------------------

const COMPRESSION_ITEMS: { difficulty: Difficulty[]; item: ChoiceItem }[] = [
  { difficulty: [1, 2], item: { ref: '1.3.3', prompt: 'Why are files compressed?', answer: 'To reduce the file size, so they use less storage space and are quicker to send', wrong: ['To make the files more secure', 'To improve the quality of the file', 'To check the file for errors'], why: 'Compression reduces file size: less storage space, less bandwidth and faster transmission.' } },
  { difficulty: [1, 2], item: { ref: '1.3.4', prompt: 'What is lossy compression?', answer: 'Compression that permanently removes some data, so the original file can’t be restored', wrong: ['Compression that keeps all the data, so the original can be restored', 'Compression that makes the file larger', 'Compression that only works on text'], why: 'Lossy compression permanently removes data, usually data people are less likely to notice.' } },
  { difficulty: [1, 2], item: { ref: '1.3.4', prompt: 'What is lossless compression?', answer: 'Compression that reduces the file size without permanently losing any data, so the original can be restored', wrong: ['Compression that permanently removes some data', 'Compression that reduces the resolution of an image', 'Compression that lowers the sample rate'], why: 'With lossless compression, the original file can be rebuilt exactly, e.g. with run-length encoding (RLE).' } },
  { difficulty: [2, 3], item: { ref: '1.3.4', prompt: 'A program’s source code is compressed to email it. Which type of compression should be used?', answer: 'Lossless, because every character must be kept exactly', wrong: ['Lossy, because the file will be smaller', 'Lossy, because people won’t notice the missing data', 'Neither: text can’t be compressed'], why: 'Losing any character would break the program, so the original must be restored exactly: lossless.' } },
  { difficulty: [2, 3], item: { ref: '1.3.4', prompt: 'A photo is compressed to put on a website, where it must load quickly. Which type of compression is most suitable?', answer: 'Lossy, because a much smaller file loads faster and the lost detail is hard to notice', wrong: ['Lossless, because lossy compression can’t be used on images', 'Lossless, because it always gives the smallest file', 'Neither: photos can’t be compressed'], why: 'Lossy compression gives a much smaller file; for a photo on a website, a small loss of quality is acceptable.' } },
  { difficulty: [2, 3], item: { ref: '1.3.4', prompt: 'Which of these is a method of lossy compression for an image?', answer: 'Reducing the colour depth', wrong: ['Run-length encoding (RLE)', 'Increasing the resolution', 'Adding a check digit'], why: 'Reducing the colour depth (or the resolution) permanently removes data. RLE is lossless.' } },
  { difficulty: [2, 3], item: { ref: '1.3.4', prompt: 'Which of these is a method of lossy compression for a sound?', answer: 'Reducing the sample rate', wrong: ['Run-length encoding (RLE)', 'Increasing the sample resolution', 'Recording for longer'], why: 'Reducing the sample rate or sample resolution permanently removes data from the sound.' } },
  { difficulty: [3], item: { ref: '1.3.4', prompt: 'Run-length encoding is used on an image where every pixel is a different colour from the one before. What happens to the file size?', answer: 'It gets larger, because every run has a length of 1 and still needs a count stored', wrong: ['It halves', 'It stays exactly the same', 'It becomes zero'], why: 'RLE stores a count and a value for each run. With no repeated values, each pixel becomes a run of 1, so the file grows.' } },
];

const compression = choiceGenerator('media.compression', 'Compression', ['1.3.3', '1.3.4'], (rng, difficulty) => rng.pick(COMPRESSION_ITEMS.filter((c) => c.difficulty.includes(difficulty))).item);

const RLE_WORDS = ['AAAABBBCCD', 'WWWWWWBBBWWWW', 'XXYYYYYYZ', 'GGGGRRRRRRBBG', 'AAABBBBBBBBCCA', 'MMMMNNNNNNNNNOO'];

const rleText: Generator<{ answer: string; text: string }, Record<string, string>> = {
  id: 'media.rle',
  title: 'Run-length encoding',
  syllabusRefs: ['1.3.4'],
  generate(seed, difficulty) {
    const rng = createRng(seed);
    let text = rng.pick(RLE_WORDS);
    if (difficulty === 3) text = rng.shuffle([...text]).join('').slice(0, 6) + text;
    const answer = encodeText(text);
    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: '1.3.4',
      prompt: `Use run-length encoding (RLE) to encode this data. Write each run as its count followed by the character, e.g. AAAB is 3A1B.`,
      display: text,
      parts: [{ id: 'answer', label: 'Encoded data', kind: 'text' }],
      inputs: {},
      expected: { answer, text },
      markScheme: [{ id: 'answer', description: answer, marks: 1 }],
      hints: ['Count how many times each character repeats in a row before it changes.'],
      workedSolution: [`Runs: ${answer.match(/\d+\D/g)?.join(', ')}.`, `Encoded: ${answer} (${answer.length} characters, from ${text.length}).`],
    };
  },
  mark(r, e) {
    const given = (r.answer ?? '').replace(/[\s,]/g, '').toUpperCase();
    const ok = given === e.answer;
    return { score: ok ? 1 : 0, maxScore: 1, perPartFeedback: [{ partId: 'answer', awarded: ok ? 1 : 0, max: 1, message: ok ? 'Correct.' : `The encoded data is ${e.answer}.` }] };
  },
};

export const MEDIA_GENERATORS = [soundSize, imageSize, units, unitOrder, soundConcepts, imageConcepts, levelsAndColours, compression, rleText];
