import {
  addGate,
  circuitToExpression,
  evaluateCircuit,
  expressionToCircuit,
  ExpressionError,
  formatExpression,
  GATE_TYPES,
  inputRows,
  inputsOf,
  parseExpression,
  removeGate,
  unusedGates,
  type Bit,
  type Circuit,
} from '@ss/logic-engine';
import { useMemo, useState, type FormEvent } from 'react';
import { CircuitCanvas } from './CircuitCanvas';
import { ConnectionsPanel } from './ConnectionsPanel';
import { GateIcon } from './GateShape';
import { TruthTableView } from './TruthTableView';

const START = 'X = (A AND B) OR NOT C';
const ALL_INPUTS = ['A', 'B', 'C'];

/** M3 Explore: build any circuit, flip the switches, and watch the truth table and expression update. */
export default function LogicExplore() {
  const [circuit, setCircuit] = useState<Circuit>(() => expressionToCircuit(parseExpression(START).expr, ALL_INPUTS));
  const [values, setValues] = useState<Record<string, Bit>>({ A: 0, B: 0, C: 0 });
  const [selected, setSelected] = useState<string | null>(null);
  const [showWorking, setShowWorking] = useState(false);
  const [exprText, setExprText] = useState(START);
  const [exprError, setExprError] = useState<string | null>(null);

  const rows = useMemo(() => inputRows(circuit.inputs), [circuit.inputs]);
  const results = useMemo(() => rows.map((r) => evaluateCircuit(circuit, r.values)), [rows, circuit]);
  const read = useMemo(() => circuitToExpression(circuit), [circuit]);
  const unused = useMemo(() => unusedGates(circuit), [circuit]);
  const currentRow = rows.findIndex((r) => circuit.inputs.every((n) => r.values[n] === (values[n] ?? 0)));

  const add = (type: (typeof GATE_TYPES)[number]) => {
    const n = circuit.gates.length;
    const next = addGate(circuit, type, 130 + (n % 4) * 140, 20 + (Math.floor(n / 4) % 4) * 85);
    setCircuit(next);
    setSelected(next.gates[next.gates.length - 1]?.id ?? null);
  };

  const setInputCount = (count: number) => {
    const inputs = ALL_INPUTS.slice(0, count);
    const keep = (s: Circuit['output']) => (s?.kind === 'input' && !inputs.includes(s.name) ? null : s);
    setCircuit({ ...circuit, inputs, output: keep(circuit.output), gates: circuit.gates.map((g) => ({ ...g, inputs: g.inputs.map(keep) })) });
  };

  const build = (e: FormEvent) => {
    e.preventDefault();
    try {
      const p = parseExpression(exprText);
      const inputs = ALL_INPUTS.slice(0, Math.max(2, ...inputsOf(p.expr).map((n) => ALL_INPUTS.indexOf(n) + 1)));
      const unknown = inputsOf(p.expr).filter((n) => !ALL_INPUTS.includes(n));
      if (unknown.length) throw new ExpressionError(`Use the inputs A, B and C (found ${unknown.join(', ')})`, 0);
      setCircuit(expressionToCircuit(p.expr, inputs, p.output ?? 'X'));
      setSelected(null);
      setExprError(null);
    } catch (err) {
      if (err instanceof ExpressionError) setExprError(err.message);
      else throw err;
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Add gates">
          {GATE_TYPES.map((t) => (
            <button key={t} type="button" onClick={() => add(t)} className="flex items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1 text-sm font-semibold hover:bg-surface-2">
              <GateIcon type={t} /> {t}
            </button>
          ))}
          <button
            type="button"
            disabled={!selected}
            onClick={() => {
              if (selected) setCircuit(removeGate(circuit, selected));
              setSelected(null);
            }}
            className="rounded-md border border-line px-2 py-1 text-sm disabled:opacity-40"
          >
            Delete gate
          </button>
          <button type="button" onClick={() => setCircuit({ ...circuit, gates: [], output: null })} className="rounded-md border border-line px-2 py-1 text-sm">
            Clear
          </button>
          <label className="ml-auto flex items-center gap-2 text-sm text-muted">
            Inputs
            <select value={circuit.inputs.length} onChange={(e) => setInputCount(Number(e.target.value))} className="rounded-md border border-line bg-surface px-2 py-1 text-fg">
              <option value={2}>A, B</option>
              <option value={3}>A, B, C</option>
            </select>
          </label>
        </div>

        <CircuitCanvas
          circuit={circuit}
          onChange={setCircuit}
          values={values}
          onToggleInput={(n) => setValues((v) => ({ ...v, [n]: v[n] ? 0 : 1 }))}
          live
          selected={selected}
          onSelect={setSelected}
        />
        <ConnectionsPanel circuit={circuit} onChange={setCircuit} />

        <form onSubmit={build} className="flex flex-wrap items-center gap-2">
          <label htmlFor="expr" className="text-sm text-muted">
            Build from an expression
          </label>
          <input
            id="expr"
            value={exprText}
            onChange={(e) => setExprText(e.target.value)}
            spellCheck={false}
            className="min-w-0 flex-1 rounded-md border border-line bg-bg px-2 py-1 font-code"
          />
          <button type="submit" className="rounded-md bg-accent px-3 py-1 text-sm font-semibold text-accent-fg">
            Build circuit
          </button>
          {exprError && <p className="w-full text-sm text-bad">{exprError}</p>}
        </form>
      </section>

      <aside className="space-y-4">
        <section>
          <h2 className="mb-1 text-sm font-bold text-muted uppercase">Expression</h2>
          {read.ok ? (
            <p className="font-code text-lg font-bold">{formatExpression(read.expr, circuit.outputName)}</p>
          ) : (
            <p className="text-sm text-muted">{read.problem}</p>
          )}
          {unused.length > 0 && (
            <p className="mt-1 text-sm text-warn">
              Not connected to {circuit.outputName}: gate{unused.length > 1 ? 's' : ''} {unused.map((g) => g.label).join(', ')}
            </p>
          )}
        </section>
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-muted uppercase">Truth table</h2>
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <input type="checkbox" checked={showWorking} onChange={(e) => setShowWorking(e.target.checked)} />
              Working columns
            </label>
          </div>
          <TruthTableView
            inputs={circuit.inputs}
            outputName={circuit.outputName}
            outputs={results.map((r) => r.output)}
            working={showWorking ? circuit.gates.map((g) => ({ label: g.label, values: results.map((r) => r.gates.get(g.id) ?? null) })) : []}
            currentRow={currentRow}
          />
          <p className="text-xs text-muted">The highlighted row matches the input switches. Click a switch to change it.</p>
        </section>
      </aside>
    </div>
  );
}
