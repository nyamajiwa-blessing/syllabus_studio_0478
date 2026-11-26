import { createRng, type Difficulty, type Generator, type MarkResult, type Rng } from '@ss/question-engine';
import { createCpu, microStep, stepInstruction, type CpuState } from './cpu';
import { assemble, formatWord, parseWord, type Program } from './isa';

// ---- multiple-choice questions -----------------------------------------------------------------

interface ChoiceItem {
  ref: string;
  prompt: string;
  answer: string;
  wrong: string[];
  why: string;
}

interface ChoiceExpected {
  answer: string;
  why: string;
}

function choiceGenerator(id: string, title: string, refs: string[], pick: (rng: Rng, difficulty: Difficulty) => ChoiceItem): Generator<ChoiceExpected, Record<string, string>> {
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

const ROLES: Record<'PC' | 'MAR' | 'MDR' | 'CIR' | 'ACC', string> = {
  PC: 'Holds the address of the next instruction to be fetched',
  MAR: 'Holds the address of the memory location that is about to be read from or written to',
  MDR: 'Holds the data or instruction that has just been read from memory, or is about to be written to memory',
  CIR: 'Holds the instruction that is currently being decoded and executed',
  ACC: 'Holds the result of calculations carried out by the ALU',
};
const REGS = Object.keys(ROLES) as (keyof typeof ROLES)[];
const FULL: Record<keyof typeof ROLES, string> = { PC: 'Program Counter (PC)', MAR: 'Memory Address Register (MAR)', MDR: 'Memory Data Register (MDR)', CIR: 'Current Instruction Register (CIR)', ACC: 'Accumulator (ACC)' };

const REGISTER_SCENARIOS: { prompt: string; reg: keyof typeof ROLES }[] = [
  { prompt: 'During the fetch stage, the instruction is copied from the MDR into which register?', reg: 'CIR' },
  { prompt: 'Which register is incremented during the fetch stage?', reg: 'PC' },
  { prompt: 'The address in the PC is copied into which register at the start of the fetch stage?', reg: 'MAR' },
  { prompt: 'An instruction arrives from memory along the data bus. Which register does it go into first?', reg: 'MDR' },
  { prompt: 'The ALU adds two numbers. Which register is the result stored in?', reg: 'ACC' },
  { prompt: 'A JMP (jump) instruction changes which instruction is fetched next. Which register does it change?', reg: 'PC' },
  { prompt: 'A value is about to be written to memory. Which register holds the address it will be written to?', reg: 'MAR' },
];

const registers = choiceGenerator('fde.registers', 'Registers', ['3.1.2'], (rng, difficulty) => {
  if (difficulty === 1) {
    const reg = rng.pick(REGS);
    return { ref: '3.1.2', prompt: `Which register: ${ROLES[reg].charAt(0).toLowerCase()}${ROLES[reg].slice(1)}?`, answer: FULL[reg], wrong: REGS.filter((r) => r !== reg).map((r) => FULL[r]), why: `The ${FULL[reg]} ${ROLES[reg].charAt(0).toLowerCase()}${ROLES[reg].slice(1)}.` };
  }
  if (difficulty === 2) {
    const reg = rng.pick(REGS);
    return { ref: '3.1.2', prompt: `What is the purpose of the ${FULL[reg]}?`, answer: ROLES[reg], wrong: rng.shuffle(REGS.filter((r) => r !== reg)).slice(0, 3).map((r) => ROLES[r]), why: `The ${reg} ${ROLES[reg].charAt(0).toLowerCase()}${ROLES[reg].slice(1)}.` };
  }
  const s = rng.pick(REGISTER_SCENARIOS);
  return { ref: '3.1.2', prompt: s.prompt, answer: FULL[s.reg], wrong: REGS.filter((r) => r !== s.reg).map((r) => FULL[r]), why: `The ${s.reg} ${ROLES[s.reg].charAt(0).toLowerCase()}${ROLES[s.reg].slice(1)}.` };
});

const COMPONENT_ITEMS: ChoiceItem[] = [
  { ref: '3.1.2', prompt: 'Which component of the CPU carries out calculations and logical operations?', answer: 'Arithmetic logic unit (ALU)', wrong: ['Control unit (CU)', 'Program counter (PC)', 'Main memory (RAM)'], why: 'The ALU carries out calculations (e.g. addition) and logical operations (e.g. comparisons).' },
  { ref: '3.1.2', prompt: 'Which component of the CPU decodes instructions and sends control signals to manage the FDE cycle?', answer: 'Control unit (CU)', wrong: ['Arithmetic logic unit (ALU)', 'Accumulator (ACC)', 'Data bus'], why: 'The control unit decodes instructions and sends signals, such as read and write, to control how data moves around the computer.' },
  { ref: '3.1.2', prompt: 'Which bus carries an address from the MAR to memory?', answer: 'Address bus', wrong: ['Data bus', 'Control bus'], why: 'The address bus carries addresses from the MAR to memory.' },
  { ref: '3.1.2', prompt: 'Which bus carries data and instructions between memory and the MDR?', answer: 'Data bus', wrong: ['Address bus', 'Control bus'], why: 'The data bus carries data and instructions between the CPU and memory, in both directions.' },
  { ref: '3.1.2', prompt: 'Which bus carries the read and write signals from the control unit?', answer: 'Control bus', wrong: ['Address bus', 'Data bus'], why: 'The control bus carries control signals, such as read and write, from the control unit.' },
  { ref: '3.1.2', prompt: 'Which bus is unidirectional (carries signals in one direction only)?', answer: 'Address bus', wrong: ['Data bus', 'Control bus'], why: 'Addresses only travel from the CPU to memory, so the address bus is unidirectional. The data and control buses are bidirectional.' },
  { ref: '3.1.2', prompt: 'Which bus is bidirectional, so that data can be read from memory and written to memory?', answer: 'Data bus', wrong: ['Address bus'], why: 'Data travels from memory to the CPU when reading and from the CPU to memory when writing, so the data bus is bidirectional.' },
  { ref: '3.1.2', prompt: 'In a Von Neumann architecture, where are the program’s instructions stored while it runs?', answer: 'In main memory (RAM), together with the data', wrong: ['In the ALU', 'In a separate memory from the data', 'On the control bus'], why: 'In the Von Neumann architecture, instructions and data are stored together in the same memory.' },
];

const components = choiceGenerator('fde.components', 'Components and buses', ['3.1.2'], (rng) => rng.pick(COMPONENT_ITEMS));

const PERFORMANCE_ITEMS: { difficulty: Difficulty; item: ChoiceItem }[] = [
  {
    difficulty: 1,
    item: { ref: '3.1.3', prompt: 'A CPU’s clock speed is increased from 2.0 GHz to 3.5 GHz. What is the effect?', answer: 'More FDE cycles can be carried out each second, so instructions are processed faster', wrong: ['More frequently used instructions can be stored close to the CPU', 'More instructions can be processed at the same time on separate cores', 'More data can be stored permanently'], why: 'The clock speed is the number of cycles per second. A higher clock speed means more FDE cycles each second.' },
  },
  {
    difficulty: 1,
    item: { ref: '3.1.3', prompt: 'A computer is upgraded from a dual-core CPU to a quad-core CPU. What is the effect?', answer: 'More instructions can be processed at the same time, one set on each core', wrong: ['Each FDE cycle is carried out faster', 'The CPU can store more data permanently', 'Fewer instructions need to be fetched from memory'], why: 'Each core can process instructions independently, so a quad-core CPU can carry out up to four FDE cycles at the same time.' },
  },
  {
    difficulty: 1,
    item: { ref: '3.1.3', prompt: 'The size of a CPU’s cache is increased. Why can this improve performance?', answer: 'More frequently used data and instructions can be stored close to the CPU, so they are fetched faster than from RAM', wrong: ['The clock produces more cycles per second', 'More instructions can run at the same time on separate cores', 'Programs can store more files'], why: 'Cache is fast memory in or near the CPU. Fetching from cache is quicker than fetching from RAM, so a bigger cache means fewer slower fetches from RAM.' },
  },
  {
    difficulty: 2,
    item: { ref: '3.1.3', prompt: 'What is a core in a CPU?', answer: 'A processing unit that can carry out the FDE cycle independently', wrong: ['A small area of fast memory', 'The part of the CPU that sends clock pulses', 'The bus that connects the CPU to memory'], why: 'Each core has its own ALU, control unit and registers, so it can fetch, decode and execute instructions by itself.' },
  },
  {
    difficulty: 2,
    item: { ref: '3.1.3', prompt: 'What is cache?', answer: 'Small, fast memory in or near the CPU that stores frequently used data and instructions', wrong: ['A processing unit inside the CPU', 'Permanent storage for programs', 'The memory that stores the computer’s start-up instructions only'], why: 'Cache stores frequently used data and instructions so the CPU doesn’t have to fetch them from the slower RAM.' },
  },
  {
    difficulty: 2,
    item: { ref: '3.1.3', prompt: 'What does the clock in a CPU do?', answer: 'Sends out regular pulses that keep the CPU’s operations in time with each other', wrong: ['Stores the date and time for the operating system', 'Counts how many programs are running', 'Stores the address of the next instruction'], why: 'The clock sends pulses at a fixed rate; each FDE cycle step happens on a pulse. The number of pulses per second is the clock speed.' },
  },
  {
    difficulty: 3,
    item: { ref: '3.1.3', prompt: 'A program runs no faster on an 8-core CPU than on a 4-core CPU with the same clock speed and cache. What is the most likely reason?', answer: 'The program can’t be split into tasks that run at the same time on different cores', wrong: ['8-core CPUs always have a slower clock', 'The cache is too large', 'The address bus is too small'], why: 'Extra cores only help when the work can be divided up. A program written to run as one sequence of instructions uses one core.' },
  },
  {
    difficulty: 3,
    item: { ref: '3.1.3', prompt: 'Why isn’t the clock speed of a CPU simply increased as far as possible?', answer: 'A faster clock produces more heat, which can make the CPU overheat and slow down or be damaged', wrong: ['A faster clock makes the cache smaller', 'The address bus can only carry one address per second', 'A faster clock reduces the number of cores'], why: 'Higher clock speeds use more power and produce more heat. An overheating CPU slows itself down or can be damaged.' },
  },
  {
    difficulty: 3,
    item: { ref: '3.1.3', prompt: 'Doubling the cache size gave a program almost no speed-up. What is the most likely reason?', answer: 'The data and instructions it uses often already fitted in the smaller cache', wrong: ['Cache only stores data, not instructions', 'The clock speed was halved', 'The program uses too many cores'], why: 'Once the frequently used data and instructions fit in the cache, extra cache has nothing more useful to store.' },
  },
];

const performance = choiceGenerator('fde.performance', 'Cores, cache and clock', ['3.1.3'], (rng, difficulty) =>
  rng.pick(PERFORMANCE_ITEMS.filter((p) => p.difficulty === difficulty)).item,
);

const CONCEPT_ITEMS: ChoiceItem[] = [
  { ref: '3.1.1', prompt: 'What is the role of the CPU?', answer: 'To process instructions and data that are input into the computer so that the result can be output', wrong: ['To store data and programs permanently', 'To display the output to the user', 'To connect the computer to a network'], why: 'The CPU processes the instructions and data that are input, so that the result can be output.' },
  { ref: '3.1.1', prompt: 'What is a microprocessor?', answer: 'A CPU on a single integrated circuit (chip)', wrong: ['A small amount of fast memory', 'A program that controls the hardware', 'A device that converts analogue data to digital'], why: 'A microprocessor is a type of integrated circuit on a single chip that does the job of a CPU.' },
  { ref: '3.1.4', prompt: 'What is an instruction set?', answer: 'The list of all the commands (machine code instructions) that a CPU can process', wrong: ['The order in which the FDE cycle happens', 'A list of the programs installed on a computer', 'The set of registers in the CPU'], why: 'An instruction set is the set of machine code commands a CPU can process. The CPU decodes each instruction it fetches using its instruction set.' },
  { ref: '3.1.4', prompt: 'A machine code program written for one CPU won’t run on a different type of CPU. Why?', answer: 'The two CPUs have different instruction sets', wrong: ['The two CPUs have different clock speeds', 'The second CPU has a smaller cache', 'The second CPU has more cores'], why: 'Each type of CPU has its own instruction set, so machine code is written for one type of CPU.' },
  { ref: '3.1.4', prompt: 'An instruction such as “ADD 20” has two parts. What are they?', answer: 'An opcode (the operation) and an operand (the data or address it uses)', wrong: ['A register and a bus', 'An input and an output', 'A fetch and a decode'], why: 'The opcode says what to do (ADD); the operand says what to do it to (address 20).' },
];

const concepts = choiceGenerator('fde.concepts', 'The CPU and instruction sets', ['3.1.1', '3.1.4'], (rng) => rng.pick(CONCEPT_ITEMS));

// ---- fetch stage order -------------------------------------------------------------------------

export const FETCH_STEPS = [
  'The address in the PC is copied to the MAR',
  'The address in the MAR is sent along the address bus',
  'A read signal is sent along the control bus',
  'The instruction at that address is sent along the data bus to the MDR',
  'The PC is incremented',
  'The instruction is copied from the MDR to the CIR',
];
const SHORT_FETCH = [0, 3, 4, 5];

const fetchOrder: Generator<{ steps: string[] }, Record<string, string>> = {
  id: 'fde.fetch-order',
  title: 'Order of the fetch stage',
  syllabusRefs: ['3.1.2'],
  generate(seed, difficulty) {
    const rng = createRng(seed);
    const steps = difficulty === 1 ? SHORT_FETCH.map((i) => FETCH_STEPS[i] as string) : FETCH_STEPS;
    const options = rng.shuffle(steps);
    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: '3.1.2',
      prompt: `Put the steps of the fetch stage of the FDE cycle in order.`,
      parts: steps.map((_, i) => ({ id: `s${i + 1}`, label: `Step ${i + 1}`, kind: 'choice' as const, options })),
      inputs: {},
      expected: { steps },
      markScheme: steps.map((s, i) => ({ id: `s${i + 1}`, description: s, marks: 1 })),
      hints: ['The PC holds the address of the next instruction, so the cycle starts with it.', 'The PC is incremented once the instruction has been fetched into the MDR.'],
      workedSolution: steps.map((s, i) => `${i + 1}. ${s}.`),
    };
  },
  mark(r, e) {
    const feedback = e.steps.map((s, i) => {
      const id = `s${i + 1}`;
      const ok = r[id] === s;
      return { partId: id, awarded: ok ? 1 : 0, max: 1, message: ok ? 'Correct.' : `Step ${i + 1}: ${s}.` };
    });
    return { score: feedback.reduce((n, f) => n + f.awarded, 0), maxScore: e.steps.length, perPartFeedback: feedback };
  },
};

// ---- register contents after a fetch -----------------------------------------------------------

const DATA_NAMES = ['A', 'B', 'C'];

/** A short straight-line program: three arithmetic/store instructions, OUT, HLT, then data. */
function traceProgram(rng: Rng): { source: string; program: Program } {
  const ops = ['LDA A', rng.pick(['ADD B', 'SUB B']), rng.pick(['ADD C', 'SUB C', 'STA C']), 'OUT', 'HLT'];
  const data = DATA_NAMES.map((n) => `${n} DAT ${rng.int(1, 40)}`);
  const source = [...ops, ...data].join('\n');
  const result = assemble(source);
  if (!result.ok) throw new Error(`Generated program didn't assemble: ${result.errors[0]?.message}`);
  return { source, program: result.program };
}

interface TraceExpected {
  answers: Record<string, string>;
  steps: string[];
}

const PART_LABELS: Record<string, string> = { PC: 'PC', MAR: 'MAR', MDR: 'MDR', CIR: 'CIR', ACC: 'ACC after the instruction has been executed' };

const traceRegisters: Generator<TraceExpected, Record<string, string>> = {
  id: 'fde.trace-registers',
  title: 'Register contents during the FDE cycle',
  syllabusRefs: ['3.1.2'],
  generate(seed, difficulty) {
    const rng = createRng(seed);
    const { program } = traceProgram(rng);
    const at = rng.int(0, 2);
    // Run the program up to the instruction at `at`, so the ACC holds a realistic value.
    let s: CpuState = createCpu(program);
    while (s.PC !== at || s.next !== 'F1') s = stepInstruction(s).state;
    const before = { PC: s.PC, ACC: s.ACC };
    const steps: string[] = [];
    for (let i = 0; i < 6; i++) {
      const r = microStep(s);
      s = r.state;
      if (r.event) steps.push(r.event.text);
    }
    const afterFetch = { ...s };
    const executed = stepInstruction(s);
    const answers: Record<string, string> = { PC: String(afterFetch.PC), MAR: String(afterFetch.MAR), MDR: formatWord(afterFetch.MDR, 'code'), CIR: formatWord(afterFetch.CIR, 'code'), ACC: String(executed.state.ACC) };
    const parts = difficulty === 1 ? ['PC', 'CIR'] : difficulty === 2 ? ['PC', 'MAR', 'MDR', 'CIR'] : ['PC', 'MAR', 'MDR', 'CIR', 'ACC'];
    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: '3.1.2',
      prompt: `The table shows the contents of memory. The PC holds ${before.PC} and the ACC holds ${before.ACC}.\nWhat do the registers hold at the end of the fetch stage?${difficulty === 3 ? ' Then give the ACC after the instruction has been executed.' : ''}\nWrite instructions as they appear in memory, e.g. LDA 12.`,
      tables: [{ caption: 'Memory', columns: ['Address', ...program.memory.slice(0, 8).map((_, a) => String(a))], rows: [['Contents', ...program.memory.slice(0, 8).map((w, a) => formatWord(w, program.kinds[a]))]] }],
      parts: parts.map((p) => ({ id: p, label: PART_LABELS[p] as string, kind: 'text' as const })),
      inputs: {},
      expected: { answers: Object.fromEntries(parts.map((p) => [p, answers[p] as string])), steps: [...steps, ...executed.events.map((e) => e.text)] },
      markScheme: parts.map((p) => ({ id: p, description: `${p}: ${answers[p]}`, marks: 1 })),
      hints: ['At the start of the fetch stage the PC’s address is copied to the MAR.', 'The PC is incremented after the instruction has been fetched.'],
      workedSolution: [...steps, ...(difficulty === 3 ? executed.events.map((e) => e.text) : [])],
    };
  },
  mark(r, e) {
    const feedback = Object.entries(e.answers).map(([id, want]) => {
      const given = (r[id] ?? '').trim();
      // MDR and CIR hold a whole instruction: accept "LDA 5", "lda 5" or its code, 105.
      const ok = id === 'MDR' || id === 'CIR' ? parseWord(given) !== null && parseWord(given) === parseWord(want) : given.replace(/\s+/g, '') === want;
      return { partId: id, awarded: ok ? 1 : 0, max: 1, message: ok ? 'Correct.' : `The ${id} holds ${want}.` };
    });
    const score = feedback.reduce((n, f) => n + f.awarded, 0);
    return { score, maxScore: feedback.length, perPartFeedback: feedback } satisfies MarkResult;
  },
};

export const FDE_GENERATORS = [fetchOrder, registers, components, traceRegisters, performance, concepts];
