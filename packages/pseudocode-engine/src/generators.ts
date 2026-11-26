/**
 * Practise and Challenge questions for M1. Expected outputs come from running
 * the programs with this interpreter, and "complete the program" answers are
 * marked by running the learner's line, so any statement that works is accepted.
 */
import { createRng, type Difficulty, type Generator, type MarkResult, type PartFeedback, type Rng } from '@ss/question-engine';
import { compile, runProgram } from './index';

const src = (lines: string[]) => lines.join('\n');

/** A generated program for "what is output?". */
interface PredictTemplate {
  ref: string;
  difficulty: Difficulty[];
  make(rng: Rng): { source: string; inputs?: string[]; files?: Record<string, string[]>; note?: string };
}

const PREDICT: PredictTemplate[] = [
  {
    ref: '7.4',
    difficulty: [1, 2],
    make(rng) {
      const a = rng.int(1, 3);
      const b = a + rng.int(2, 4);
      const k = rng.int(1, 4);
      return {
        source: src(['DECLARE Total : INTEGER', 'DECLARE Count : INTEGER', 'Total ← 0', `FOR Count ← ${a} TO ${b}`, `    Total ← Total + Count * ${k}`, 'NEXT Count', 'OUTPUT Total']),
      };
    },
  },
  {
    ref: '8.1',
    difficulty: [1, 2],
    make(rng) {
      const start = rng.pick([40, 50, 64, 80, 100, 90]);
      const stop = rng.pick([3, 5, 8]);
      return { source: src(['DECLARE Number : INTEGER', `Number ← ${start}`, `WHILE Number > ${stop} DO`, '    Number ← DIV(Number, 2)', '    OUTPUT Number', 'ENDWHILE']) };
    },
  },
  {
    ref: '8.1',
    difficulty: [1],
    make(rng) {
      const mark = rng.int(25, 95);
      return {
        source: src([
          'DECLARE Mark : INTEGER',
          `Mark ← ${mark}`,
          'IF Mark >= 70',
          '  THEN',
          '    OUTPUT "Distinction"',
          '  ELSE',
          '    IF Mark >= 50',
          '      THEN',
          '        OUTPUT "Pass"',
          '      ELSE',
          '        OUTPUT "Fail"',
          '    ENDIF',
          'ENDIF',
        ]),
      };
    },
  },
  {
    ref: '8.1',
    difficulty: [1, 2],
    make(rng) {
      const a = rng.int(13, 60);
      const b = rng.int(3, 9);
      return { source: src(['DECLARE A : INTEGER', 'DECLARE B : INTEGER', `A ← ${a}`, `B ← ${b}`, 'OUTPUT DIV(A, B)', 'OUTPUT MOD(A, B)', 'OUTPUT A * 2 - B']) };
    },
  },
  {
    ref: '8.1',
    difficulty: [2],
    make(rng) {
      const s = rng.int(1, 4);
      const step = rng.int(2, 3);
      const e = s + step * rng.int(2, 4);
      return { source: src(['DECLARE Count : INTEGER', `FOR Count ← ${s} TO ${e} STEP ${step}`, '    OUTPUT Count * Count', 'NEXT Count']) };
    },
  },
  {
    ref: '8.1',
    difficulty: [2, 3],
    make(rng) {
      const value = rng.int(15, 40);
      const d = rng.int(4, 9);
      return {
        source: src(['DECLARE Value : INTEGER', 'DECLARE Count : INTEGER', `Value ← ${value}`, 'Count ← 0', 'REPEAT', `    Value ← Value - ${d}`, '    Count ← Count + 1', 'UNTIL Value <= 0', 'OUTPUT Count', 'OUTPUT Value']),
      };
    },
  },
  {
    ref: '8.1',
    difficulty: [2],
    make(rng) {
      const choice = rng.pick(['A', 'S', 'D', 'X']);
      const score = rng.int(5, 20);
      return {
        source: src([
          'DECLARE Choice : CHAR',
          'DECLARE Score : INTEGER',
          `Score ← ${score}`,
          `Choice ← '${choice}'`,
          'CASE OF Choice',
          "    'A' : Score ← Score + 5",
          "    'S' : Score ← Score - 3",
          "    'D' : Score ← Score * 2",
          '    OTHERWISE OUTPUT "Unknown"',
          'ENDCASE',
          'OUTPUT Score',
        ]),
      };
    },
  },
  {
    ref: '8.1',
    difficulty: [2, 3],
    make(rng) {
      const word = rng.pick(['Computer', 'Keyboard', 'Pseudocode', 'Algorithm', 'Database']);
      const start = rng.int(1, 3);
      const len = rng.int(2, 4);
      return { source: src(['DECLARE Word : STRING', `Word ← "${word}"`, 'OUTPUT LENGTH(Word)', `OUTPUT SUBSTRING(Word, ${start}, ${len})`, `OUTPUT UCASE(SUBSTRING(Word, 1, ${len}))`]) };
    },
  },
  {
    ref: '8.1',
    difficulty: [2, 3],
    make(rng) {
      const m = rng.int(2, 5);
      const c = rng.int(1, 9);
      const x = rng.int(2, 7);
      return {
        source: src([
          'FUNCTION Calculate(X : INTEGER) RETURNS INTEGER',
          `    RETURN X * ${m} + ${c}`,
          'ENDFUNCTION',
          '',
          'DECLARE Result : INTEGER',
          `Result ← Calculate(${x})`,
          'OUTPUT Result',
          'OUTPUT Calculate(Result)',
        ]),
      };
    },
  },
  {
    ref: '8.2',
    difficulty: [3],
    make(rng) {
      const values = Array.from({ length: 5 }, () => rng.int(1, 40));
      return {
        source: src([
          'DECLARE Numbers : ARRAY[1:5] OF INTEGER',
          'DECLARE Index : INTEGER',
          'DECLARE Max : INTEGER',
          'DECLARE Total : INTEGER',
          ...values.map((v, i) => `Numbers[${i + 1}] ← ${v}`),
          'Max ← Numbers[1]',
          'Total ← 0',
          'FOR Index ← 1 TO 5',
          '    Total ← Total + Numbers[Index]',
          '    IF Numbers[Index] > Max',
          '      THEN',
          '        Max ← Numbers[Index]',
          '    ENDIF',
          'NEXT Index',
          'OUTPUT Max',
          'OUTPUT Total',
        ]),
      };
    },
  },
  {
    ref: '8.1',
    difficulty: [3],
    make(rng) {
      const n = rng.int(3, 9);
      const upTo = rng.int(2, 4);
      return {
        source: src([
          'PROCEDURE Times(Number : INTEGER, Limit : INTEGER)',
          '    DECLARE Count : INTEGER',
          '    FOR Count ← 1 TO Limit',
          '        OUTPUT Number, " x ", Count, " = ", Number * Count',
          '    NEXT Count',
          'ENDPROCEDURE',
          '',
          `CALL Times(${n}, ${upTo})`,
          `CALL Times(${n + 1}, 1)`,
        ]),
      };
    },
  },
  {
    ref: '8.3',
    difficulty: [3],
    make(rng) {
      const [x, y, z] = rng.shuffle(['Bread', 'Milk', 'Apples', 'Rice', 'Eggs', 'Tea']) as [string, string, string];
      return {
        source: src([
          'DECLARE First : STRING',
          'DECLARE Second : STRING',
          'OPENFILE "List.txt" FOR WRITE',
          `WRITEFILE "List.txt", "${x}"`,
          `WRITEFILE "List.txt", "${y}"`,
          'CLOSEFILE "List.txt"',
          'OPENFILE "List.txt" FOR WRITE',
          `WRITEFILE "List.txt", "${z}"`,
          `WRITEFILE "List.txt", "${x}"`,
          'CLOSEFILE "List.txt"',
          'OPENFILE "List.txt" FOR READ',
          'READFILE "List.txt", First',
          'READFILE "List.txt", Second',
          'CLOSEFILE "List.txt"',
          'OUTPUT Second',
          'OUTPUT First',
        ]),
      };
    },
  },
];

interface PredictExpected {
  source: string;
  output: string[];
}

const linesOf = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '');

export const predictOutput: Generator<PredictExpected, Record<string, string>> = {
  id: 'pseudo.predict-output',
  title: 'What does this program output?',
  syllabusRefs: ['7.4', '8.1', '8.2', '8.3'],
  generate(seed, difficulty) {
    const rng = createRng(seed);
    const t = rng.pick(PREDICT.filter((p) => p.difficulty.includes(difficulty)));
    const made = t.make(rng);
    const run = runProgram(made.source, made.inputs ?? [], { files: made.files });
    if (run.status !== 'finished') throw new Error(`Generated program didn't finish: ${run.error?.message ?? run.status}`);
    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: t.ref,
      prompt: 'What does this program output? Write each output on a new line.',
      display: made.source,
      parts: [{ id: 'output', label: 'Output', kind: 'code' }],
      inputs: {},
      expected: { source: made.source, output: run.output },
      markScheme: [{ id: 'output', description: run.output.join('\n'), marks: run.output.length }],
      hints: ['Dry-run the program line by line, writing down each variable’s value as it changes.', 'OUTPUT writes one line each time it runs.'],
      workedSolution: [`The program outputs ${run.output.length} line${run.output.length === 1 ? '' : 's'}:`, ...run.output.map((l) => `  ${l}`), 'Open it in Explore and step through it to see why.'],
    };
  },
  mark(r, e) {
    const given = linesOf(r.output ?? '');
    let correct = 0;
    e.output.forEach((line, i) => {
      if ((given[i] ?? '') === line.trim()) correct++;
    });
    const extra = Math.max(0, given.length - e.output.length);
    const score = Math.max(0, correct - extra);
    return {
      score,
      maxScore: e.output.length,
      perPartFeedback: [
        {
          partId: 'output',
          awarded: score,
          max: e.output.length,
          message: score === e.output.length ? 'Correct.' : `The output is:\n${e.output.join('\n')}${extra ? `\n(${extra} extra line${extra === 1 ? '' : 's'} cost a mark each.)` : ''}`,
        },
      ],
    };
  },
};

// ---- complete the program -------------------------------------------------------------------------

interface CompleteTemplate {
  ref: string;
  difficulty: Difficulty[];
  task: string;
  lines: string[];
  /** Index (0-based) of the missing line. */
  missing: number;
  /** Inputs for test `k` (0, 1 or 2). */
  inputs(rng: Rng, k: number): string[];
}

const nums = (rng: Rng, n: number, lo = 1, hi = 50) => Array.from({ length: n }, () => String(rng.int(lo, hi)));

const COMPLETE: CompleteTemplate[] = [
  {
    ref: '7.4',
    difficulty: [1],
    task: 'This program should input five numbers and output their total.',
    lines: ['DECLARE Total : INTEGER', 'DECLARE Number : INTEGER', 'DECLARE Count : INTEGER', 'Total ← 0', 'FOR Count ← 1 TO 5', '    INPUT Number', '    Total ← Total + Number', 'NEXT Count', 'OUTPUT Total'],
    missing: 6,
    inputs: (rng) => nums(rng, 5),
  },
  {
    ref: '7.4',
    difficulty: [1, 2],
    task: 'This program should count how many of six marks are 50 or more.',
    lines: ['DECLARE Mark : INTEGER', 'DECLARE PassCount : INTEGER', 'DECLARE Index : INTEGER', 'PassCount ← 0', 'FOR Index ← 1 TO 6', '    INPUT Mark', '    IF Mark >= 50', '      THEN', '        PassCount ← PassCount + 1', '    ENDIF', 'NEXT Index', 'OUTPUT PassCount'],
    missing: 8,
    inputs: (rng) => nums(rng, 6, 20, 90),
  },
  {
    ref: '7.4',
    difficulty: [2],
    task: 'This program should input five numbers and output the largest.',
    lines: ['DECLARE Number : INTEGER', 'DECLARE Max : INTEGER', 'DECLARE Count : INTEGER', 'INPUT Max', 'FOR Count ← 2 TO 5', '    INPUT Number', '    IF Number > Max', '      THEN', '        Max ← Number', '    ENDIF', 'NEXT Count', 'OUTPUT Max'],
    missing: 8,
    inputs: (rng) => nums(rng, 5, 1, 99),
  },
  {
    ref: '7.4',
    difficulty: [2],
    task: 'This program should input four numbers and output their average.',
    lines: ['DECLARE Total : INTEGER', 'DECLARE Number : INTEGER', 'DECLARE Count : INTEGER', 'DECLARE Average : REAL', 'Total ← 0', 'FOR Count ← 1 TO 4', '    INPUT Number', '    Total ← Total + Number', 'NEXT Count', 'Average ← Total / 4', 'OUTPUT Average'],
    missing: 9,
    inputs: (rng) => nums(rng, 4),
  },
  {
    ref: '8.1',
    difficulty: [2, 3],
    task: 'This program should keep inputting numbers and adding them up until -1 is input, then output the total. The -1 is not added.',
    lines: ['DECLARE Total : INTEGER', 'DECLARE Number : INTEGER', 'Total ← 0', 'INPUT Number', 'WHILE Number <> -1 DO', '    Total ← Total + Number', '    INPUT Number', 'ENDWHILE', 'OUTPUT Total'],
    missing: 4,
    inputs: (rng) => [...nums(rng, rng.int(2, 5)), '-1'],
  },
  {
    ref: '7.4',
    difficulty: [3],
    task: 'This program should search an array of five names for the name input, and output whether it was found.',
    lines: [
      'DECLARE Names : ARRAY[1:5] OF STRING',
      'DECLARE Target : STRING',
      'DECLARE Index : INTEGER',
      'DECLARE Found : BOOLEAN',
      'Names[1] ← "Ali"',
      'Names[2] ← "Bea"',
      'Names[3] ← "Cy"',
      'Names[4] ← "Dee"',
      'Names[5] ← "Eve"',
      'INPUT Target',
      'Found ← FALSE',
      'FOR Index ← 1 TO 5',
      '    IF Names[Index] = Target',
      '      THEN',
      '        Found ← TRUE',
      '    ENDIF',
      'NEXT Index',
      'IF Found',
      '  THEN',
      '    OUTPUT "Found"',
      '  ELSE',
      '    OUTPUT "Not found"',
      'ENDIF',
    ],
    missing: 14,
    // One name that is in the list, one that isn't, and one either way.
    inputs: (rng, k) => [k === 0 ? rng.pick(['Ali', 'Bea', 'Cy', 'Dee', 'Eve']) : k === 1 ? rng.pick(['Zed', 'Kim']) : rng.pick(['Ali', 'Eve', 'Kim'])],
  },
  {
    ref: '8.1',
    difficulty: [3],
    task: 'This program should input a number and output its digits added together, e.g. 472 gives 13.',
    lines: ['DECLARE Number : INTEGER', 'DECLARE DigitTotal : INTEGER', 'INPUT Number', 'DigitTotal ← 0', 'WHILE Number > 0 DO', '    DigitTotal ← DigitTotal + MOD(Number, 10)', '    Number ← DIV(Number, 10)', 'ENDWHILE', 'OUTPUT DigitTotal'],
    missing: 5,
    inputs: (rng) => [String(rng.int(100, 99999))],
  },
];

const GAP = '……………………………………';

interface CompleteExpected {
  lines: string[];
  missing: number;
  tests: { inputs: string[]; output: string[] }[];
}

/** Put the learner's line in the gap, keeping the gap's indentation. */
export function fillGap(lines: readonly string[], index: number, answer: string): string {
  const indent = /^\s*/.exec(lines[index] ?? '')?.[0] ?? '';
  return lines.map((l, i) => (i === index ? indent + answer.trim() : l)).join('\n');
}

export const completeProgram: Generator<CompleteExpected, Record<string, string>> = {
  id: 'pseudo.complete-program',
  title: 'Complete the program',
  syllabusRefs: ['7.4', '8.1'],
  generate(seed, difficulty) {
    const rng = createRng(seed);
    const t = rng.pick(COMPLETE.filter((c) => c.difficulty.includes(difficulty)));
    const model = t.lines.join('\n');
    const tests = Array.from({ length: 3 }, (_, k) => {
      const inputs = t.inputs(rng, k);
      return { inputs, output: runProgram(model, inputs).output };
    });
    const shown = t.lines.map((l, i) => (i === t.missing ? `${/^\s*/.exec(l)?.[0] ?? ''}${GAP}` : l));
    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: t.ref,
      prompt: `${t.task} One line is missing. Write the missing line.`,
      display: shown.map((l, i) => `${String(i + 1).padStart(2)}  ${l}`).join('\n'),
      parts: [{ id: 'line', label: `Line ${t.missing + 1}`, kind: 'text' }],
      inputs: {},
      expected: { lines: t.lines, missing: t.missing, tests },
      markScheme: [{ id: 'line', description: (t.lines[t.missing] as string).trim(), marks: 1 }],
      hints: ['Look at which variables are declared and what the program outputs at the end.', 'Use ← for assignment, e.g. Total ← Total + Number.'],
      workedSolution: [`One answer: ${(t.lines[t.missing] as string).trim()}`, 'Any line that makes the program work for every test is accepted.'],
    };
  },
  mark(r, e) {
    const answer = (r.line ?? '').trim();
    const model = (e.lines[e.missing] as string).trim();
    let message: string;
    let ok = false;
    if (!answer) message = `One answer: ${model}`;
    else {
      const source = fillGap(e.lines, e.missing, answer);
      const compiled = compile(source);
      const error = compiled.diagnostics.find((d) => d.severity === 'error');
      if (error) message = `That line doesn't work here: ${error.message} One answer: ${model}`;
      else {
        const failed = e.tests.find((t) => {
          const run = runProgram(source, t.inputs, { maxSteps: 50_000 });
          return run.status !== 'finished' || run.output.join('\n') !== t.output.join('\n');
        });
        ok = !failed;
        message = ok ? 'Correct: the program works for every test.' : `With your line, inputs ${failed?.inputs.join(', ')} should output ${failed?.output.join(' / ')}, but don't. One answer: ${model}`;
      }
    }
    const feedback: PartFeedback[] = [{ partId: 'line', awarded: ok ? 1 : 0, max: 1, message }];
    return { score: ok ? 1 : 0, maxScore: 1, perPartFeedback: feedback } satisfies MarkResult;
  },
};

// ---- concepts --------------------------------------------------------------------------------------

interface ConceptItem {
  ref: string;
  prompt: string;
  display?: string;
  answer: string;
  wrong: string[];
  why: string;
}

const CONCEPTS: ConceptItem[] = [
  { ref: '8.1', prompt: 'Which data type should store this value?', display: "'Y'", answer: 'CHAR', wrong: ['STRING', 'BOOLEAN', 'INTEGER'], why: 'A single character in single quotes is a CHAR.' },
  { ref: '8.1', prompt: 'Which data type should store this value?', display: '"Mendez"', answer: 'STRING', wrong: ['CHAR', 'REAL', 'BOOLEAN'], why: 'Text in double quotes is a STRING.' },
  { ref: '8.1', prompt: 'Which data type should store this value?', display: '19.99', answer: 'REAL', wrong: ['INTEGER', 'STRING', 'CHAR'], why: 'A number with a fractional part is a REAL.' },
  { ref: '8.1', prompt: 'Which data type should store this value?', display: 'FALSE', answer: 'BOOLEAN', wrong: ['STRING', 'CHAR', 'INTEGER'], why: 'TRUE and FALSE are BOOLEAN values.' },
  { ref: '8.1', prompt: 'Which data type should store this value?', display: '-12', answer: 'INTEGER', wrong: ['REAL', 'CHAR', 'BOOLEAN'], why: 'A whole number (positive or negative) is an INTEGER.' },
  { ref: '8.1', prompt: 'What type of loop is this?', display: 'FOR Count ← 1 TO 10\n    OUTPUT Count\nNEXT Count', answer: 'Count-controlled loop', wrong: ['Pre-condition loop', 'Post-condition loop', 'Selection'], why: 'A FOR loop repeats a set number of times: it is count-controlled.' },
  { ref: '8.1', prompt: 'What type of loop is this?', display: 'WHILE Total < 100 DO\n    INPUT Number\n    Total ← Total + Number\nENDWHILE', answer: 'Pre-condition loop', wrong: ['Count-controlled loop', 'Post-condition loop', 'Selection'], why: 'WHILE checks the condition before each repetition, so it may run zero times.' },
  { ref: '8.1', prompt: 'What type of loop is this?', display: 'REPEAT\n    INPUT Password\nUNTIL Password = "Secret1"', answer: 'Post-condition loop', wrong: ['Count-controlled loop', 'Pre-condition loop', 'Selection'], why: 'REPEAT … UNTIL checks the condition after each repetition, so it always runs at least once.' },
  { ref: '8.1', prompt: 'Which programming concept does this code use?', display: "CASE OF Grade\n    'A' : OUTPUT \"Excellent\"\n    'B' : OUTPUT \"Good\"\n    OTHERWISE OUTPUT \"Keep going\"\nENDCASE", answer: 'Selection', wrong: ['Iteration', 'Sequence', 'Totalling'], why: 'CASE OF chooses which statement runs: it is selection.' },
  { ref: '8.1', prompt: 'What is the difference between a function and a procedure?', answer: 'A function returns a value; a procedure does not', wrong: ['A procedure returns a value; a function does not', 'A function can’t have parameters', 'A procedure can only be called once'], why: 'A FUNCTION uses RETURN to give back a value that can be used in an expression; a PROCEDURE is called with CALL.' },
  { ref: '8.1', prompt: 'Why should a value such as VAT ← 0.2 be declared as a constant?', answer: 'Its value can’t be changed by mistake while the program runs, and it only needs updating in one place', wrong: ['Constants use less memory than variables', 'Constants can be input by the user', 'Constants make the program run faster'], why: 'A CONSTANT stays the same while the program runs, and changing it in one place updates the whole program.' },
  { ref: '8.1', prompt: 'What is a local variable?', answer: 'A variable declared inside a subroutine, which can only be used in that subroutine', wrong: ['A variable that can be used anywhere in the program', 'A variable whose value never changes', 'A variable stored in a file'], why: 'Local variables exist only inside the procedure or function where they are declared; global variables can be used anywhere.' },
  { ref: '8.1', prompt: 'What is output by OUTPUT MOD(17, 5)?', answer: '2', wrong: ['3', '3.4', '12'], why: 'MOD gives the remainder: 17 ÷ 5 = 3 remainder 2.' },
  { ref: '8.1', prompt: 'What is output by OUTPUT DIV(17, 5)?', answer: '3', wrong: ['2', '3.4', '85'], why: 'DIV gives the whole-number part of the division: 17 ÷ 5 = 3 remainder 2.' },
  { ref: '8.2', prompt: 'How many elements does this array have?', display: 'DECLARE Grid : ARRAY[1:4, 1:3] OF INTEGER', answer: '12', wrong: ['7', '4', '3'], why: 'A 2D array with 4 rows and 3 columns has 4 × 3 = 12 elements.' },
  { ref: '8.3', prompt: 'Why are files used to store data?', answer: 'So data is kept after the program closes and can be used again later', wrong: ['So the program runs faster', 'Because variables can only store numbers', 'So the data can’t be changed'], why: 'Data in variables is lost when the program ends; storing it in a file keeps it permanently.' },
  { ref: '8.3', prompt: 'A file is opened FOR WRITE and three lines are written. What happens to the lines that were in the file before?', answer: 'They are replaced: opening a file for WRITE starts it empty', wrong: ['The new lines are added to the end', 'The program stops with an error', 'The old lines are kept at the top'], why: 'Opening a file FOR WRITE creates a new, empty file, so anything already in it is lost.' },
];

export const concepts: Generator<{ answer: string; why: string }, Record<string, string>> = {
  id: 'pseudo.concepts',
  title: 'Programming concepts',
  syllabusRefs: ['8.1', '8.2', '8.3'],
  generate(seed, difficulty) {
    const rng = createRng(seed);
    const item = rng.pick(CONCEPTS);
    return {
      generatorId: this.id,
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
    return { score: ok ? 1 : 0, maxScore: 1, perPartFeedback: [{ partId: 'answer', awarded: ok ? 1 : 0, max: 1, message: `${ok ? 'Correct. ' : `The answer is ${e.answer}. `}${e.why}` }] };
  },
};

export const PSEUDOCODE_GENERATORS = [predictOutput, completeProgram, concepts];
