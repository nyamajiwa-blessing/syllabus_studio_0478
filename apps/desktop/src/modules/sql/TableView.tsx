import { formatCell, TYPE_LABELS, type Table } from '@ss/sql-engine';
import { DataTable } from '../../shared/DataTable';

/** A database table with each field's data type and the primary key marked. */
export function TableView({ table, showTypes = true, showKey = true, maxHeight }: { table: Table; showTypes?: boolean; showKey?: boolean; maxHeight?: string }) {
  return (
    <DataTable
      caption={
        <>
          Table: <span className="font-code">{table.name}</span>
          <span className="ml-2 font-normal text-muted">
            ({table.rows.length} records, {table.fields.length} fields)
          </span>
        </>
      }
      columns={table.fields.map((f) => (
        <span key={f.name}>
          {f.name}
          {showKey && f.name === table.primaryKey && (
            <span className="ml-1 rounded border border-warn/60 px-1 font-sans text-xs text-warn" title="Primary key">
              key
            </span>
          )}
        </span>
      ))}
      headerExtra={showTypes ? table.fields.map((f) => TYPE_LABELS[f.type]) : undefined}
      rows={table.rows.map((r) => r.map((c, i) => formatCell(c, table.fields[i]?.type)))}
      maxHeight={maxHeight}
    />
  );
}
