/** A syllabus reference such as "1.1.6" or "7.5(a)". */
export type SyllabusRef = string;

export type Difficulty = 1 | 2 | 3;

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  1: 'Foundation',
  2: 'Standard',
  3: 'Stretch',
};

/** One creditworthy point, in the style of a Cambridge mark scheme. */
export interface MarkPoint {
  id: string;
  description: string;
  marks: number;
}

/** One answer box in a multi-part question. */
export interface AnswerPart {
  id: string;
  label: string;
  /** 'code': a multi-line, fixed-width box (e.g. for SQL). */
  kind: 'text' | 'choice' | 'code';
  /** Choices, for kind 'choice'. */
  options?: string[];
}

/** A table shown with a question (e.g. the data an SQL query runs on). */
export interface TableDisplay {
  caption?: string;
  columns: string[];
  rows: string[][];
}

/** A learner's answer: one string, or one string per part for multi-part questions. */
export type QuestionResponse = string | Record<string, string>;

export interface Question<Expected = unknown> {
  generatorId: string;
  seed: number;
  difficulty: Difficulty;
  syllabusRef: SyllabusRef;
  prompt: string;
  /** Answer boxes for multi-part questions; the response is then keyed by part id. Omit for one text answer. */
  parts?: AnswerPart[];
  /** Fixed-width text shown under the prompt, e.g. binary numbers set out for column addition. */
  display?: string;
  /** Tables to show with the question. */
  tables?: TableDisplay[];
  /** Generator-specific data the UI needs to render the question. */
  inputs: Record<string, unknown>;
  expected: Expected;
  markScheme: MarkPoint[];
  /** Shown one at a time in Practise mode; never in Challenge mode. */
  hints: string[];
  /** Method, step by step. Both papers are calculator-free, so method matters. */
  workedSolution: string[];
}

export interface PartFeedback {
  partId: string;
  awarded: number;
  max: number;
  message: string;
}

export interface MarkResult {
  score: number;
  maxScore: number;
  perPartFeedback: PartFeedback[];
}

export interface Generator<Expected = unknown, Response = string> {
  id: string;
  title: string;
  syllabusRefs: SyllabusRef[];
  generate(seed: number, difficulty: Difficulty): Question<Expected>;
  mark(response: Response, expected: Expected): MarkResult;
}
