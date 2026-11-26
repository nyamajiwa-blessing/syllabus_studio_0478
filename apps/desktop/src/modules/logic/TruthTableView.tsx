import { inputRows, type Bit } from '@ss/logic-engine';

interface Props {
  inputs: readonly string[];
  outputName: string;
  /** Known output values (omit when the learner is filling them in). */
  outputs?: readonly (Bit | null)[];
  /** Working columns for intermediate gates. */
  working?: { label: string; values: readonly (Bit | null)[] }[];
  /** Learner's answers for the output column; makes it editable. */
  answer?: readonly (Bit | null)[];
  onAnswer?(row: number, value: Bit | null): void;
  wrongRows?: ReadonlySet<number>;
  /** Row matching the current switch positions. */
  currentRow?: number;
}

const cycle = (v: Bit | null): Bit | null => (v === null ? 0 : v === 0 ? 1 : 0);

export function TruthTableView({ inputs, outputName, outputs, working = [], answer, onAnswer, wrongRows, currentRow }: Props) {
  const rows = inputRows(inputs);
  const cell = 'border border-line px-3 py-1 text-center';
  return (
    <table className="border-collapse font-code text-sm">
      <thead>
        <tr className="bg-surface-2">
          {inputs.map((n) => (
            <th key={n} scope="col" className={cell}>
              {n}
            </th>
          ))}
          {working.map((w) => (
            <th key={w.label} scope="col" className={`${cell} font-normal text-muted`}>
              {w.label}
            </th>
          ))}
          <th scope="col" className={`${cell} border-l-2 border-l-fg`}>
            {outputName}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const wrong = wrongRows?.has(i);
          return (
            <tr key={i} className={currentRow === i ? 'bg-accent/15' : ''}>
              {r.inputs.map((b, j) => (
                <td key={j} className={cell}>
                  {b}
                </td>
              ))}
              {working.map((w) => (
                <td key={w.label} className={`${cell} text-muted`}>
                  {w.values[i] ?? '?'}
                </td>
              ))}
              <td className={`${cell} border-l-2 border-l-fg p-0 ${wrong ? 'bg-bad/15' : ''}`}>
                {answer && onAnswer ? (
                  <button
                    type="button"
                    onClick={() => onAnswer(i, cycle(answer[i] ?? null))}
                    onKeyDown={(e) => {
                      if (e.key === '0' || e.key === '1') onAnswer(i, Number(e.key) as Bit);
                      if (e.key === 'Backspace' || e.key === 'Delete') onAnswer(i, null);
                    }}
                    aria-label={`${outputName} when ${inputs.map((n, j) => `${n} = ${r.inputs[j]}`).join(', ')}: ${answer[i] ?? 'blank'}${wrong ? ', wrong' : ''}`}
                    className="h-8 w-full min-w-10 font-bold hover:bg-accent/10"
                  >
                    {answer[i] ?? ''}
                  </button>
                ) : (
                  <span className="block px-3 py-1 font-bold">{outputs?.[i] ?? '?'}</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
