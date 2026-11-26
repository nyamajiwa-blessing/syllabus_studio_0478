import { FDE_GENERATORS } from '@ss/cpu-engine';
import { MEDIA_GENERATORS } from '@ss/media-engine';
import { NETWORK_GENERATORS } from '@ss/network-engine';
import { NUMBER_GENERATORS } from '@ss/number-engine';
import type { Generator } from '@ss/question-engine';
import { SQL_GENERATORS } from './sql/content';
import { VALIDATION_GENERATORS } from './validation/content';
import type { Mode } from '../platform/progress';

export type Paper = 1 | 2;

export interface ModuleInfo {
  id: string;
  code: string;
  title: string;
  summary: string;
  paper: Paper;
  syllabusRefs: string[];
  /** Delivery phase from docs/implementation-plan.md §9. */
  phase: number;
  /** Practise-mode generators available so far. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  generators: Generator<any, any>[];
  /** Modes with a working tool (registered in screens/ModuleScreen.tsx). */
  tools?: Mode[];
}

/** The nine modules, in plan order (docs/implementation-plan.md §1.2). */
export const MODULES: readonly ModuleInfo[] = [
  {
    id: 'pseudocode',
    code: 'M1',
    title: 'Pseudocode Interpreter',
    summary: 'Write, run, step through and debug exam-style pseudocode.',
    paper: 2,
    syllabusRefs: ['7.2(c)', '7.3', '7.4', '7.9', '8.1', '8.2', '8.3'],
    phase: 1,
    generators: [],
    tools: ['explore'],
  },
  {
    id: 'trace',
    code: 'M2',
    title: 'Trace Table Trainer',
    summary: 'Dry-run algorithms, complete trace tables and fix planted errors.',
    paper: 2,
    syllabusRefs: ['7.7', '7.8', '7.3'],
    phase: 2,
    generators: [],
    tools: ['explore', 'practise', 'challenge'],
  },
  {
    id: 'logic',
    code: 'M3',
    title: 'Logic Circuit Builder',
    summary: 'Build circuits, generate truth tables and convert between forms.',
    paper: 2,
    syllabusRefs: ['10.1', '10.2', '10.3'],
    phase: 3,
    generators: [],
    tools: ['explore', 'practise', 'challenge'],
  },
  {
    id: 'numbers',
    code: 'M4',
    title: 'Number Systems Suite',
    summary: 'Binary, denary and hex conversions, binary addition, shifts and two’s complement.',
    paper: 1,
    syllabusRefs: ['1.1.1', '1.1.2', '1.1.3', '1.1.4', '1.1.5', '1.1.6'],
    phase: 4,
    generators: NUMBER_GENERATORS,
    tools: ['explore'],
  },
  {
    id: 'fde',
    code: 'M5',
    title: 'FDE Cycle Simulator',
    summary: 'Watch the fetch–decode–execute cycle move data between registers and buses.',
    paper: 1,
    syllabusRefs: ['3.1.1', '3.1.2', '3.1.3', '3.1.4'],
    phase: 7,
    generators: FDE_GENERATORS,
    tools: ['explore'],
  },
  {
    id: 'media',
    code: 'M6',
    title: 'Sound & Image Lab',
    summary: 'Sample rate, resolution, colour depth, file sizes and lossy compression.',
    paper: 1,
    syllabusRefs: ['1.2.2', '1.2.3', '1.3.1', '1.3.2', '1.3.3', '1.3.4'],
    phase: 8,
    generators: MEDIA_GENERATORS,
    tools: ['explore'],
  },
  {
    id: 'sql',
    code: 'M7',
    title: 'SQL Sandbox',
    summary: 'Design single-table databases and write the 0478 subset of SQL.',
    paper: 2,
    syllabusRefs: ['9.1', '9.2', '9.3', '9.4'],
    phase: 5,
    generators: SQL_GENERATORS,
    tools: ['explore', 'practise'],
  },
  {
    id: 'validation',
    code: 'M8',
    title: 'Validation & Test Data Lab',
    summary: 'Validation and verification checks, test data types and check digits.',
    paper: 2,
    syllabusRefs: ['7.5(a)', '7.5(b)', '7.6', '2.2.3'],
    phase: 6,
    generators: VALIDATION_GENERATORS,
    tools: ['explore', 'practise'],
  },
  {
    id: 'network',
    code: 'M9',
    title: 'Packet Switching & Error Detection',
    summary: 'Packets, routing, parity, checksums, echo checks and ARQ.',
    paper: 1,
    syllabusRefs: ['2.1.1', '2.2.1', '2.2.2', '2.2.3', '2.2.4'],
    phase: 9,
    // Check digits (2.2.3) are taught in M8; their questions are shared here.
    generators: [...NETWORK_GENERATORS, ...VALIDATION_GENERATORS.filter((g) => g.id.startsWith('checkdigit.'))],
    tools: ['explore'],
  },
];

export function findModule(id: string): ModuleInfo | undefined {
  return MODULES.find((m) => m.id === id);
}
