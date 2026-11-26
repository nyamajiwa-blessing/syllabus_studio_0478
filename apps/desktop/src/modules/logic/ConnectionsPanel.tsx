import { connect, createsCycle, type Circuit, type Source } from '@ss/logic-engine';

const encode = (s: Source | null) => (!s ? '' : s.kind === 'input' ? `in:${s.name}` : `gate:${s.id}`);
const decode = (v: string): Source | null =>
  v.startsWith('in:') ? { kind: 'input', name: v.slice(3) } : v.startsWith('gate:') ? { kind: 'gate', id: v.slice(5) } : null;

/**
 * Every wire as a drop-down, so the whole circuit can be built from the keyboard
 * (and checked at a glance).
 */
export function ConnectionsPanel({ circuit, onChange }: { circuit: Circuit; onChange(c: Circuit): void }) {
  const options = (forGate?: string) => [
    ...circuit.inputs.map((name) => ({ value: `in:${name}`, label: `Input ${name}` })),
    ...circuit.gates
      .filter((g) => g.id !== forGate && !(forGate && createsCycle(circuit, { kind: 'gate', id: g.id }, forGate)))
      .map((g) => ({ value: `gate:${g.id}`, label: `Gate ${g.label} (${g.type})` })),
  ];

  const select = (value: string, label: string, onSelect: (v: string) => void, forGate?: string) => (
    <select value={value} onChange={(e) => onSelect(e.target.value)} aria-label={label} className="rounded border border-line bg-surface px-1 py-0.5 text-xs">
      <option value="">— not connected —</option>
      {options(forGate).map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );

  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted">Connections (keyboard wiring)</summary>
      <table className="mt-2 text-xs">
        <tbody>
          {circuit.gates.map((g) => (
            <tr key={g.id}>
              <th scope="row" className="pr-2 text-left font-code whitespace-nowrap">
                {g.label} {g.type}
              </th>
              {g.inputs.map((s, i) => (
                <td key={i} className="pr-2 pb-1">
                  {select(
                    encode(s),
                    `Gate ${g.label} input ${i + 1}`,
                    (v) => onChange(connect(circuit, decode(v), { kind: 'gate', id: g.id, index: i })),
                    g.id,
                  )}
                </td>
              ))}
            </tr>
          ))}
          <tr>
            <th scope="row" className="pr-2 text-left font-code">
              Output {circuit.outputName}
            </th>
            <td colSpan={2}>{select(encode(circuit.output), `Output ${circuit.outputName}`, (v) => onChange(connect(circuit, decode(v), { kind: 'output' })))}</td>
          </tr>
        </tbody>
      </table>
    </details>
  );
}
