import { createRng, type Difficulty, type Generator, type MarkResult, type PartFeedback, type Rng } from '@ss/question-engine';
import { bitsToString, charBits, checkBlock, classifyError, CHECKSUM_METHODS, ERROR_NAMES, flipBit, interfere, parityBit, parityBlock, passesParity, withParity, type Bit, type ErrorKind, type Parity } from './errors';

// ---- multiple choice ---------------------------------------------------------------------------

interface ChoiceItem {
  ref: string;
  prompt: string;
  answer: string;
  wrong: string[];
  why: string;
  display?: string;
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
        ...(item.display ? { display: item.display } : {}),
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

const PACKET_ITEMS: { difficulty: Difficulty[]; item: ChoiceItem }[] = [
  { difficulty: [1, 2], item: { ref: '2.1.1', prompt: 'Which part of a packet holds the actual data being sent?', answer: 'Payload', wrong: ['Header', 'Trailer', 'Checksum'], why: 'The payload is the actual data the packet carries.' } },
  { difficulty: [1, 2], item: { ref: '2.1.1', prompt: 'Which part of a packet holds the destination address, the packet number and the originator’s address?', answer: 'Header', wrong: ['Payload', 'Trailer', 'Parity byte'], why: 'The header contains the destination address, the packet number and the originator’s address.' } },
  { difficulty: [1, 2], item: { ref: '2.1.1', prompt: 'What does the trailer of a packet contain?', answer: 'A way of identifying the end of the packet, and an error check', wrong: ['The destination address', 'The actual data being sent', 'The packet number and the originator’s address'], why: 'The trailer marks the end of the packet and holds error-checking data, such as a checksum.' } },
  { difficulty: [2, 3], item: { ref: '2.1.1', prompt: 'Which of these is not stored in a packet’s header?', answer: 'The data being sent', wrong: ['The destination address', 'The packet number', 'The originator’s address'], why: 'The data being sent is the payload. The header holds the destination address, the packet number and the originator’s address.' } },
  { difficulty: [2, 3], item: { ref: '2.1.1', prompt: 'Packets from one message can arrive in a different order from the one they were sent in. How does the receiver put them back in order?', answer: 'Using the packet number in each header', wrong: ['Using the originator’s address', 'Using the order they arrive in', 'Using the trailer’s end marker'], why: 'Each packet’s header holds its packet number, so the receiver can reorder the packets once they have all arrived.' } },
  { difficulty: [2, 3], item: { ref: '2.1.1', prompt: 'In packet switching, what decides the route each packet takes?', answer: 'Each router, which chooses the best next step for that packet when it arrives', wrong: ['The sender, which fixes one route for all packets', 'The receiver, which requests each packet', 'The packet number'], why: 'Each router decides where to send a packet next, based on the current state of the network, so packets can take different routes.' } },
  { difficulty: [3], item: { ref: '2.1.1', prompt: 'Why might packets from the same message take different routes?', answer: 'Routers send each packet the quickest way at that moment, avoiding congested or broken links', wrong: ['Each packet has a different destination address', 'Packets are always sent along the longest route', 'The receiver asks for different routes'], why: 'Routers choose a route for each packet separately, based on traffic at that moment, so some packets go a different way.' } },
  { difficulty: [3], item: { ref: '2.1.1', prompt: 'Which is a benefit of packet switching?', answer: 'If a link fails, packets can be sent another way, so the message still arrives', wrong: ['Packets always arrive in the order they were sent', 'Packets never need error checking', 'Only one route is ever used, so it is simpler'], why: 'Packets can be re-routed around congestion or broken links, and many messages can share the same links.' } },
];

const packetsQ = choiceGenerator('network.packets', 'Packets and packet switching', ['2.1.1'], (rng, d) => rng.pick(PACKET_ITEMS.filter((p) => p.difficulty.includes(d))).item);

// ---- interference ----------------------------------------------------------------------------------

const errorType = choiceGenerator('network.error-type', 'Data loss, gain or change', ['2.2.1'], (rng, difficulty) => {
  const sent = Array.from({ length: difficulty === 1 ? 8 : 16 }, () => (rng.next() < 0.5 ? 0 : 1)) as Bit[];
  const kind = rng.pick<ErrorKind>(['loss', 'gain', 'change']);
  const r = interfere(sent, kind, rng, difficulty === 3 ? 2 : 1);
  const actual = classifyError(sent, r.received);
  const name = actual === 'none' ? 'Data change' : ERROR_NAMES[actual];
  return {
    ref: '2.2.1',
    prompt: 'This data was sent, but interference changed it. Which type of error has happened?',
    display: `Sent:     ${bitsToString(sent)}\nReceived: ${bitsToString(r.received)}`,
    answer: name,
    wrong: Object.values(ERROR_NAMES).filter((n) => n !== name),
    why:
      actual === 'loss'
        ? `${sent.length - r.received.length} bit${sent.length - r.received.length === 1 ? ' is' : 's are'} missing: the received data is shorter. This is data loss.`
        : actual === 'gain'
          ? `Extra bits have appeared: the received data is longer. This is data gain.`
          : 'The data is the same length but some bits are different. This is data change.',
  };
});

// ---- parity ----------------------------------------------------------------------------------------

interface ParityExpected {
  answers: Record<string, string>;
  why: string[];
}

function markParts(r: Record<string, string>, e: ParityExpected, labels: Record<string, string>): MarkResult {
  const feedback: PartFeedback[] = Object.entries(e.answers).map(([id, want]) => {
    const norm = (v: string) => v.replace(/\s/g, '').toLowerCase();
    const ok = norm(r[id] ?? '') === norm(want);
    return { partId: id, awarded: ok ? 1 : 0, max: 1, message: ok ? 'Correct.' : `${labels[id] ?? id}: ${want}.` };
  });
  return { score: feedback.reduce((n, f) => n + f.awarded, 0), maxScore: feedback.length, perPartFeedback: feedback };
}

const parityByte: Generator<ParityExpected & { kind: 'add' | 'check' }, Record<string, string>> = {
  id: 'network.parity-bit',
  title: 'Parity bits',
  syllabusRefs: ['2.2.2'],
  generate(seed, difficulty) {
    const rng = createRng(seed);
    const parity = rng.pick<Parity>(['even', 'odd']);
    const data = Array.from({ length: 7 }, () => (rng.next() < 0.5 ? 0 : 1)) as Bit[];
    const ones = data.filter((b) => b === 1).length;
    if (difficulty === 1 || (difficulty === 2 && rng.next() < 0.5)) {
      const p = parityBit(data, parity);
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '2.2.2',
        prompt: `These 7 bits are sent using ${parity} parity. The parity bit is added as the left-most bit.\nWhat is the parity bit, and what is the complete byte?`,
        display: bitsToString(data),
        parts: [
          { id: 'bit', label: 'Parity bit', kind: 'text' },
          { id: 'byte', label: 'Complete byte', kind: 'text' },
        ],
        inputs: {},
        expected: { kind: 'add', answers: { bit: String(p), byte: bitsToString(withParity(data, parity)) }, why: [`The data has ${ones} 1s.`, `With ${parity} parity the total number of 1s must be ${parity}, so the parity bit is ${p}.`, `Byte: ${bitsToString(withParity(data, parity))}.`] },
        markScheme: [
          { id: 'bit', description: String(p), marks: 1 },
          { id: 'byte', description: bitsToString(withParity(data, parity)), marks: 1 },
        ],
        hints: ['Count the 1s in the data.', `${parity === 'even' ? 'Even' : 'Odd'} parity: the byte must have an ${parity} number of 1s, including the parity bit.`],
        workedSolution: [`The data has ${ones} 1s.`, `With ${parity} parity the total must be ${parity}, so the parity bit is ${p}.`, `Byte: ${bitsToString(withParity(data, parity))}.`],
      };
    }
    // Check received bytes: which have an error?
    const bytes = Array.from({ length: 4 }, () => {
      const b = withParity(Array.from({ length: 7 }, () => (rng.next() < 0.5 ? 0 : 1)) as Bit[], parity);
      if (rng.next() < 0.4) {
        const i = rng.int(0, 7);
        b[i] = (1 - (b[i] as Bit)) as Bit;
      }
      return b;
    });
    const answers = Object.fromEntries(bytes.map((b, i) => [`b${i + 1}`, passesParity(b, parity) ? 'Passes' : 'Error']));
    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: '2.2.2',
      prompt: `These bytes were received using ${parity} parity. For each byte, does it pass the parity check, or has an error been detected?`,
      display: bytes.map((b, i) => `Byte ${i + 1}: ${bitsToString(b)}`).join('\n'),
      parts: bytes.map((_, i) => ({ id: `b${i + 1}`, label: `Byte ${i + 1}`, kind: 'choice' as const, options: ['Passes', 'Error'] })),
      inputs: {},
      expected: { kind: 'check', answers, why: bytes.map((b, i) => `Byte ${i + 1} has ${b.filter((x) => x === 1).length} 1s: ${passesParity(b, parity) ? `${parity}, so it passes` : `not ${parity}, so an error is detected`}.`) },
      markScheme: bytes.map((_, i) => ({ id: `b${i + 1}`, description: answers[`b${i + 1}`] as string, marks: 1 })),
      hints: [`Count the 1s in each byte, including the parity bit. With ${parity} parity the count must be ${parity}.`],
      workedSolution: bytes.map((b, i) => `Byte ${i + 1} has ${b.filter((x) => x === 1).length} 1s: ${passesParity(b, parity) ? `${parity}, so it passes` : `not ${parity}, so an error is detected`}.`),
    };
  },
  mark(r, e) {
    if (e.kind === 'check') {
      const feedback: PartFeedback[] = Object.entries(e.answers).map(([id, want], i) => {
        const ok = r[id] === want;
        return { partId: id, awarded: ok ? 1 : 0, max: 1, message: ok ? 'Correct.' : (e.why[i] as string) };
      });
      return { score: feedback.reduce((n, f) => n + f.awarded, 0), maxScore: feedback.length, perPartFeedback: feedback };
    }
    return markParts(r, e, { bit: 'The parity bit is', byte: 'The complete byte is' });
  },
};

/** A parity block with one changed bit: the learner names the byte and bit. */
export function parityBlockQuestion(seed: number, rows: number) {
  const rng = createRng(seed);
  const parity = rng.pick<Parity>(['even', 'odd']);
  const word = rng.pick(['NETWORK', 'PACKETS', 'ROUTERS', 'CHECKED', 'PARITY!', 'BINARY1', 'TRAILER', 'HEADERS']).slice(0, rows);
  const clean = parityBlock([...word].map((c) => charBits(c)), parity);
  const row = rng.int(0, rows - 1);
  const column = rng.int(0, 7);
  const received = flipBit(clean, row, column);
  return { parity, clean, received, row, column, check: checkBlock(received) };
}

const blockQ: Generator<ParityExpected, Record<string, string>> = {
  id: 'network.parity-block',
  title: 'Parity blocks',
  syllabusRefs: ['2.2.2'],
  generate(seed, difficulty) {
    const rows = difficulty === 1 ? 4 : difficulty === 2 ? 6 : 7;
    const q = parityBlockQuestion(seed, rows);
    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: '2.2.2',
      prompt: `This parity block was sent using ${q.parity} parity. The first bit of each byte is its parity bit, and the last row is the parity byte. One bit was changed during transmission.\nWhich byte, and which bit, was changed?`,
      tables: [
        {
          columns: ['', 'Bit 1 (parity)', 'Bit 2', 'Bit 3', 'Bit 4', 'Bit 5', 'Bit 6', 'Bit 7', 'Bit 8'],
          rows: [...q.received.rows.map((r, i) => [`Byte ${i + 1}`, ...r.map(String)]), ['Parity byte', ...q.received.parityByte.map(String)]],
        },
      ],
      parts: [
        { id: 'byte', label: 'Byte number', kind: 'text' },
        { id: 'bit', label: 'Bit number', kind: 'text' },
      ],
      inputs: {},
      expected: {
        answers: { byte: String(q.row + 1), bit: String(q.column + 1) },
        why: [`Byte ${q.row + 1} has the wrong parity: it doesn't have an ${q.parity} number of 1s.`, `Bit column ${q.column + 1} has the wrong parity.`, `The changed bit is where they cross: byte ${q.row + 1}, bit ${q.column + 1}.`],
      },
      markScheme: [
        { id: 'byte', description: String(q.row + 1), marks: 1 },
        { id: 'bit', description: String(q.column + 1), marks: 1 },
      ],
      hints: [`Count the 1s in each byte (row). Which one isn't ${q.parity}?`, 'Now count the 1s in each column, including the parity byte. Which column fails?'],
      workedSolution: [`Byte ${q.row + 1} has the wrong parity: it doesn't have an ${q.parity} number of 1s.`, `Bit column ${q.column + 1} has the wrong parity.`, `The changed bit is where they cross: byte ${q.row + 1}, bit ${q.column + 1}.`],
    };
  },
  mark: (r, e) => markParts(r, e, { byte: 'The byte is', bit: 'The bit is' }),
};

// ---- checksum ---------------------------------------------------------------------------------------

const checksumQ: Generator<ParityExpected & { method: string }, Record<string, string>> = {
  id: 'network.checksum',
  title: 'Checksums',
  syllabusRefs: ['2.2.2'],
  generate(seed, difficulty) {
    const rng = createRng(seed);
    const method = difficulty === 1 ? (CHECKSUM_METHODS[0] as (typeof CHECKSUM_METHODS)[number]) : rng.pick(CHECKSUM_METHODS);
    const bytes = Array.from({ length: difficulty === 1 ? 3 : 5 }, () => rng.int(20, 250));
    const sum = method.compute(bytes);
    if (difficulty === 3) {
      const match = rng.next() < 0.5;
      const received = match ? bytes : bytes.map((b, i) => (i === rng.int(0, bytes.length - 1) ? b + rng.pick([-1, 1]) * rng.int(1, 9) : b));
      const recomputed = method.compute(received);
      const verdict = recomputed === sum ? 'No error detected' : 'Error detected';
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '2.2.2',
        prompt: `Checksum method: ${method.description}\nThe sender calculated a checksum of ${sum}. The receiver got these bytes. Calculate the checksum the receiver works out, and say whether an error is detected.`,
        display: received.join('  '),
        parts: [
          { id: 'checksum', label: 'Receiver’s checksum', kind: 'text' },
          { id: 'verdict', label: 'Result', kind: 'choice', options: ['No error detected', 'Error detected'] },
        ],
        inputs: {},
        expected: { method: method.id, answers: { checksum: String(recomputed), verdict }, why: [...method.working(received), recomputed === sum ? `It matches ${sum}: no error detected.` : `It doesn't match ${sum}: an error is detected, so the data is sent again.`] },
        markScheme: [
          { id: 'checksum', description: String(recomputed), marks: 1 },
          { id: 'verdict', description: verdict, marks: 1 },
        ],
        hints: ['Work out the checksum from the bytes received, using the method given.', 'Compare it with the checksum the sender worked out.'],
        workedSolution: [...method.working(received), recomputed === sum ? `It matches ${sum}: no error detected.` : `It doesn't match ${sum}: an error is detected.`],
      };
    }
    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: '2.2.2',
      prompt: `Checksum method: ${method.description}\nCalculate the checksum for these bytes (in denary).`,
      display: bytes.join('  '),
      parts: [{ id: 'checksum', label: 'Checksum', kind: 'text' }],
      inputs: {},
      expected: { method: method.id, answers: { checksum: String(sum) } as Record<string, string>, why: method.working(bytes) },
      markScheme: [{ id: 'checksum', description: String(sum), marks: 1 }],
      hints: ['Add up all the bytes first.'],
      workedSolution: method.working(bytes),
    };
  },
  mark(r, e) {
    const result = markParts(r, e, { checksum: 'The checksum is', verdict: 'The result is' });
    const first = result.perPartFeedback[0];
    if (first && first.awarded === 0) first.message = `${e.why.join(' ')}`;
    return result;
  },
};

// ---- echo checks and ARQ ----------------------------------------------------------------------------

const DETECTION_ITEMS: { difficulty: Difficulty[]; item: ChoiceItem }[] = [
  { difficulty: [1, 2], item: { ref: '2.2.2', prompt: 'How does an echo check work?', answer: 'The receiver sends a copy of the data back, and the sender compares it with what it sent', wrong: ['The sender adds an extra bit to make the number of 1s even', 'The sender calculates a value from the data and sends it with the data', 'The receiver waits for a timeout before accepting the data'], why: 'In an echo check, the data is sent back to the sender, which compares the two copies. If they differ, there was an error.' } },
  { difficulty: [2, 3], item: { ref: '2.2.2', prompt: 'An echo check shows the data sent back doesn’t match. Why can’t the sender be sure the receiver got the wrong data?', answer: 'The error might have happened when the data was sent back, not on the way there', wrong: ['Echo checks only work on text', 'The parity bit might be wrong', 'The packets arrived out of order'], why: 'The echo check can’t tell whether the error happened on the way to the receiver or on the way back.' } },
  { difficulty: [1, 2], item: { ref: '2.2.2', prompt: 'How does a checksum detect errors?', answer: 'A value is calculated from the data before sending and recalculated on arrival; if the values differ, there is an error', wrong: ['An extra bit is added to each byte', 'The data is sent back to the sender to compare', 'Each packet is numbered'], why: 'The sender calculates a checksum and sends it with the data. The receiver calculates it again and compares.' } },
  { difficulty: [2, 3], item: { ref: '2.2.2', prompt: 'Two bits in the same byte are changed during transmission. Why might a parity check not detect this?', answer: 'Changing two bits keeps the number of 1s odd or even, so the parity is still correct', wrong: ['Parity checks only check the first bit', 'The parity bit is always lost', 'Parity checks only work on numbers'], why: 'Two changes cancel out: the count of 1s goes up and down by one each time, so its parity is unchanged.' } },
  { difficulty: [2, 3], item: { ref: '2.2.2', prompt: 'What is the advantage of a parity block over a parity bit on each byte?', answer: 'It can find exactly which bit was changed, from the row and column that fail', wrong: ['It needs no extra bits', 'It detects errors in the packet number', 'It sends the data back to the sender'], why: 'With a parity bit on each byte and a parity byte for each column, the failing row and column cross at the changed bit.' } },
];

const ARQ_ITEMS: { difficulty: Difficulty[]; item: ChoiceItem }[] = [
  { difficulty: [1, 2], item: { ref: '2.2.4', prompt: 'In an Automatic Repeat reQuest (ARQ), what does the receiver send when a packet arrives without an error?', answer: 'A positive acknowledgement', wrong: ['A negative acknowledgement', 'The packet back to the sender', 'Nothing'], why: 'The receiver sends a positive acknowledgement to tell the sender the packet arrived correctly.' } },
  { difficulty: [1, 2], item: { ref: '2.2.4', prompt: 'In ARQ, what is a timeout?', answer: 'A set time the sender waits for an acknowledgement before sending the data again', wrong: ['The time it takes a packet to cross the network', 'A message that ends the connection', 'The time the receiver takes to check the data'], why: 'If no acknowledgement arrives within the timeout, the sender assumes the data was lost and resends it.' } },
  { difficulty: [2, 3], item: { ref: '2.2.4', prompt: 'A packet arrives with an error detected by its checksum. What happens in ARQ?', answer: 'The receiver sends a negative acknowledgement, and the sender resends the packet', wrong: ['The receiver corrects the error itself', 'The receiver sends a positive acknowledgement', 'The sender waits for the next packet'], why: 'The receiver requests the packet again with a negative acknowledgement (or by sending nothing, so the timeout triggers a resend).' } },
  { difficulty: [2, 3], item: { ref: '2.2.4', prompt: 'A packet arrives correctly, but its acknowledgement is lost. What happens next?', answer: 'The timeout runs out, so the sender resends the packet, and the receiver discards the duplicate', wrong: ['The receiver sends the packet back', 'The sender moves on to the next packet straight away', 'The packet is deleted from the receiver'], why: 'The sender never gets the acknowledgement, so it resends after the timeout. The receiver spots the repeated packet number and discards the copy.' } },
  { difficulty: [3], item: { ref: '2.2.4', prompt: 'Why does the receiver in ARQ need the packet number?', answer: 'To recognise a resent packet it already has, and discard the duplicate', wrong: ['To calculate the checksum', 'To find the originator’s address', 'To set the timeout'], why: 'If an acknowledgement is lost, the same packet is sent again; the packet number shows it is a duplicate.' } },
];

const detection = choiceGenerator('network.detection', 'Error detection methods', ['2.2.2'], (rng, d) => rng.pick(DETECTION_ITEMS.filter((p) => p.difficulty.includes(d))).item);
const arq = choiceGenerator('network.arq', 'Automatic Repeat reQuest (ARQ)', ['2.2.4'], (rng, d) => rng.pick(ARQ_ITEMS.filter((p) => p.difficulty.includes(d))).item);

export const NETWORK_GENERATORS = [packetsQ, errorType, parityByte, blockQ, checksumQ, detection, arq];
