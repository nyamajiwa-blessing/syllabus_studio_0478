import type { ReactNode } from 'react';

/** A scrollable data table with a sticky header, e.g. a database table or query results. */
export function DataTable({
  columns,
  rows,
  caption,
  maxHeight = '18rem',
  headerExtra,
  rowClass,
}: {
  columns: readonly ReactNode[];
  rows: readonly (readonly ReactNode[])[];
  caption?: ReactNode;
  maxHeight?: string;
  /** Extra line under each column heading (e.g. the data type). */
  headerExtra?: readonly ReactNode[];
  rowClass?(row: number): string;
}) {
  return (
    <div className="space-y-1">
      {caption && <p className="text-sm font-semibold">{caption}</p>}
      {/* Focusable, so keyboard users can scroll a long or wide table. */}
      <div tabIndex={0} role="region" aria-label={typeof caption === 'string' ? caption : 'Table'} className="overflow-auto rounded-md border border-line" style={{ maxHeight }}>
        <table className="w-full border-collapse font-code text-sm">
          <thead className="sticky top-0 bg-surface-2">
            <tr>
              {columns.map((c, i) => (
                <th key={i} scope="col" className="border-b border-line px-2 py-1 text-left font-bold whitespace-nowrap">
                  {c}
                  {headerExtra?.[i] && <div className="font-sans text-xs font-normal text-muted">{headerExtra[i]}</div>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="px-2 py-2 font-sans text-muted italic">
                  No records
                </td>
              </tr>
            )}
            {rows.map((r, i) => (
              <tr key={i} className={`border-b border-line last:border-0 ${rowClass?.(i) ?? ''}`}>
                {r.map((c, j) => (
                  <td key={j} className="px-2 py-1 whitespace-nowrap">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
