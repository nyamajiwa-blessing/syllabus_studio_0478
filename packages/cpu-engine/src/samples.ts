/** Sample programs for the teaching CPU (plan §5, M5 acceptance criteria). */
export interface SampleProgram {
  id: string;
  title: string;
  description: string;
  source: string;
  /** Inputs to suggest (and to use in tests). */
  inputs: number[];
  expectedOutputs: number[];
}

export const SAMPLE_PROGRAMS: readonly SampleProgram[] = [
  {
    id: 'add-stored',
    title: 'Add two stored numbers',
    description: 'Loads a number from memory, adds another, stores and outputs the total. No input needed.',
    source: `// Add two numbers held in memory
        LDA A       // ACC ← value at A
        ADD B       // ACC ← ACC + value at B
        STA TOTAL   // TOTAL ← ACC
        OUT
        HLT
A       DAT 7
B       DAT 5
TOTAL   DAT 0`,
    inputs: [],
    expectedOutputs: [12],
  },
  {
    id: 'add-two',
    title: 'Add two numbers',
    description: 'Inputs two numbers and outputs their total.',
    source: `// Input two numbers and output the total
        INP
        STA FIRST   // keep the first number
        INP
        ADD FIRST
        OUT
        HLT
FIRST   DAT 0`,
    inputs: [8, 15],
    expectedOutputs: [23],
  },
  {
    id: 'double',
    title: 'Input and double',
    description: 'Inputs a number and outputs double its value.',
    source: `// Input a number and output double it
        INP
        STA NUM
        ADD NUM     // NUM + NUM
        OUT
        HLT
NUM     DAT 0`,
    inputs: [21],
    expectedOutputs: [42],
  },
  {
    id: 'countdown',
    title: 'Countdown',
    description: 'Inputs a positive number and counts down to 0, using a loop with BRZ and JMP.',
    source: `// Count down from a positive number to 0
        INP
LOOP    OUT
        SUB ONE
        BRZ DONE    // stop when the ACC reaches 0
        JMP LOOP
DONE    OUT
        HLT
ONE     DAT 1`,
    inputs: [3],
    expectedOutputs: [3, 2, 1, 0],
  },
];
