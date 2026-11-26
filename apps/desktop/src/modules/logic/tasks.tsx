import pack from '@ss/content/logic-problems.json';
import { importedItems, withImported } from '../../platform/content';
import {
  addGate,
  emptyCircuit,
  evaluate,
  expressionToCircuit,
  formatExpression,
  GATE_TYPES,
  inputRows,
  parseExpression,
  randomExpression,
  removeGate,
  type Bit,
  type Circuit,
  type LogicAnswer,
  type LogicTask,
  type Representation,
  type Target,
} from '@ss/logic-engine';
import { createRng, validateContentPack, type Difficulty } from '@ss/question-engine';
import { useState } from 'react';
import { CircuitCanvas } from './CircuitCanvas';
import { ConnectionsPanel } from './ConnectionsPanel';
import { GateIcon } from './GateShape';
import { TruthTableView } from './TruthTableView';

const parsed = validateContentPack(pack);
if (!parsed.ok) throw new Error(`Bundled logic problems are invalid: ${parsed.errors.join('; ')}`);
export const LOGIC_PROBLEMS = withImported(
  parsed.pack.items.flatMap((i) => (i.kind === 'logic-problem' ? [i] : [])),
  importedItems('logic-problem'),
);

export const REPRESENTATIONS: { value: Representation; label: string }[] = [
  { value: 'statement', label: 'Problem statement' },
  { value: 'expression', label: 'Logic expression' },
  { value: 'circuit', label: 'Logic circuit' },
  { value: 'table', label: 'Truth table' },
];

export const label = (r: Representation) => REPRESENTATIONS.find((x) => x.value === r)?.label ?? r;

export function makeTask(source: Representation, target: Target, seed: number, difficulty: Difficulty): LogicTask {
  if (source === 'statement') {
    const rng = createRng(seed);
    const problem = rng.pick(LOGIC_PROBLEMS);
    return {
      source,
      target,
      inputs: [...problem.inputs],
      outputName: problem.output,
      expected: parseExpression(problem.expression).expr,
      statement: problem.statement,
    };
  }
  const { inputs, expr } = randomExpression(seed, difficulty);
  return { source, target, inputs, outputName: 'X', expected: expr };
}

export interface AnswerState {
  expression: string;
  circuit: Circuit;
  table: (Bit | null)[];
}

export function initialAnswer(task: LogicTask): AnswerState {
  return {
    expression: '',
    circuit: emptyCircuit(task.inputs, task.outputName),
    table: inputRows(task.inputs).map(() => null),
  };
}

export function toAnswer(task: LogicTask, a: AnswerState): LogicAnswer {
  if (task.target === 'expression') return { kind: 'expression', text: a.expression };
  if (task.target === 'circuit') return { kind: 'circuit', circuit: a.circuit };
  return { kind: 'table', outputs: a.table };
}

const ZEROS = { A: 0, B: 0, C: 0 } as const;

/** The problem, shown in its source form. */
export function TaskSource({ task }: { task: LogicTask }) {
  switch (task.source) {
    case 'statement':
      return <blockquote className="rounded-md border-l-4 border-accent bg-surface p-3 text-lg">{task.statement}</blockquote>;
    case 'expression':
      return <p className="rounded-md bg-surface p-3 font-code text-xl font-bold">{formatExpression(task.expected, task.outputName)}</p>;
    case 'circuit':
      return <CircuitCanvas circuit={expressionToCircuit(task.expected, task.inputs, task.outputName)} values={ZEROS} live={false} />;
    case 'table':
      return (
        <TruthTableView
          inputs={task.inputs}
          outputName={task.outputName}
          outputs={inputRows(task.inputs).map((r) => evaluate(task.expected, r.values))}
        />
      );
  }
}

export function instruction(task: LogicTask): string {
  const from = task.source === 'statement' ? 'statement' : task.source === 'table' ? 'truth table' : task.source;
  switch (task.target) {
    case 'circuit':
      return `Draw the logic circuit for this ${from}.${task.source !== 'table' ? ' Draw it exactly as given; don’t simplify.' : ''}`;
    case 'expression':
      return `Write the logic expression for this ${from}.${task.source !== 'table' ? ' Write it exactly as given; don’t simplify.' : ''}`;
    case 'table':
      return `Complete the truth table for this ${from}. Click a cell to change it, or type 0 or 1.`;
  }
}

/** Where the learner gives their answer, in the target form. */
export function AnswerEditor({
  task,
  answer,
  onChange,
  live,
  wrongRows,
}: {
  task: LogicTask;
  answer: AnswerState;
  onChange(a: AnswerState): void;
  /** Light up wires and allow switching inputs (practice only). */
  live: boolean;
  wrongRows?: ReadonlySet<number>;
}) {
  const [values, setValues] = useState<Record<string, Bit>>({ A: 0, B: 0, C: 0 });
  const [selected, setSelected] = useState<string | null>(null);

  if (task.target === 'expression') {
    return (
      <label className="flex items-center gap-2">
        <span className="font-code text-lg font-bold">{task.outputName} =</span>
        <input
          value={answer.expression}
          onChange={(e) => onChange({ ...answer, expression: e.target.value })}
          placeholder="e.g. (A AND B) OR NOT C"
          spellCheck={false}
          autoComplete="off"
          aria-label="Your logic expression"
          className="min-w-0 flex-1 rounded-md border border-line bg-bg px-3 py-2 font-code text-lg"
        />
      </label>
    );
  }

  if (task.target === 'table') {
    return (
      <TruthTableView
        inputs={task.inputs}
        outputName={task.outputName}
        answer={answer.table}
        onAnswer={(i, v) => onChange({ ...answer, table: answer.table.map((x, j) => (j === i ? v : x)) })}
        wrongRows={wrongRows}
      />
    );
  }

  const setCircuit = (circuit: Circuit) => onChange({ ...answer, circuit });
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Add gates">
        {GATE_TYPES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              const n = answer.circuit.gates.length;
              const c = addGate(answer.circuit, t, 130 + (n % 4) * 140, 20 + (Math.floor(n / 4) % 4) * 85);
              setCircuit(c);
              setSelected(c.gates[c.gates.length - 1]?.id ?? null);
            }}
            className="flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-0.5 text-xs font-semibold hover:bg-surface-2"
          >
            <GateIcon type={t} /> {t}
          </button>
        ))}
        <button
          type="button"
          disabled={!selected}
          onClick={() => {
            if (selected) setCircuit(removeGate(answer.circuit, selected));
            setSelected(null);
          }}
          className="rounded-md border border-line px-2 py-1 text-xs disabled:opacity-40"
        >
          Delete gate
        </button>
      </div>
      <CircuitCanvas
        circuit={answer.circuit}
        onChange={setCircuit}
        values={values}
        onToggleInput={live ? (n) => setValues((v) => ({ ...v, [n]: v[n] ? 0 : 1 })) : undefined}
        live={live}
        selected={selected}
        onSelect={setSelected}
      />
      <ConnectionsPanel circuit={answer.circuit} onChange={setCircuit} />
    </div>
  );
}
