import { formatCell, makeDatabase, runSql, SqlError, type ResultSet } from '@ss/sql-engine';
import { useMemo, useState } from 'react';
import { DataTable } from '../../shared/DataTable';
import { SQL_TABLES } from './content';
import { TableView } from './TableView';

const EXAMPLES: Record<string, string[]> = {
  Books: [
    'SELECT * FROM Books;',
    "SELECT Title, Author FROM Books WHERE Genre = 'Fiction' ORDER BY Title;",
    'SELECT Title, Price FROM Books WHERE Price > 10 OR Available = FALSE;',
    'SELECT COUNT(*) FROM Books WHERE Published > #01/01/2020#;',
  ],
  Results: [
    "SELECT Runner, Time FROM Results WHERE Event = '100m' ORDER BY Time ASC;",
    "SELECT SUM(Points) FROM Results WHERE House = 'B';",
    'SELECT Runner, Event FROM Results WHERE Year = 11 AND Points >= 8;',
  ],
  Shop: [
    'SELECT ItemName, Stock FROM Shop WHERE Reorder = TRUE;',
    "SELECT ItemName, Price FROM Shop WHERE Category = 'Uniform' ORDER BY Price DESC;",
    'SELECT SUM(Stock) FROM Shop;',
  ],
};

/** M7 Explore: run 0478 SQL against the bundled tables. */
export default function SqlExplore() {
  const db = useMemo(() => makeDatabase(SQL_TABLES), []);
  const [tableName, setTableName] = useState(SQL_TABLES[0]?.name ?? '');
  const [sql, setSql] = useState(EXAMPLES.Books?.[1] ?? '');
  const [result, setResult] = useState<ResultSet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const table = SQL_TABLES.find((t) => t.name === tableName) ?? SQL_TABLES[0];

  const run = (text = sql) => {
    try {
      setResult(runSql(text, db));
      setError(null);
    } catch (e) {
      if (!(e instanceof SqlError)) throw e;
      setResult(null);
      setError(e.message);
    }
  };

  if (!table) return null;
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="space-y-3">
        <div role="tablist" aria-label="Table" className="flex flex-wrap gap-2">
          {SQL_TABLES.map((t) => (
            <button
              key={t.name}
              type="button"
              role="tab"
              aria-selected={t.name === table.name}
              onClick={() => setTableName(t.name)}
              className="rounded-md border border-line px-3 py-1 font-code text-sm aria-selected:border-accent aria-selected:bg-accent/10"
            >
              {t.name}
            </button>
          ))}
        </div>
        {table.description && <p className="text-sm text-muted">{table.description}</p>}
        <TableView table={table} maxHeight="26rem" />
      </section>

      <section className="space-y-3">
        <label htmlFor="sql" className="block text-sm font-medium">
          SQL query <span className="font-normal text-muted">(Ctrl+Enter to run)</span>
        </label>
        <textarea
          id="sql"
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              run();
            }
          }}
          rows={6}
          spellCheck={false}
          className="w-full rounded-md border border-line bg-bg p-3 font-code text-base"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => run()} className="rounded-md bg-accent px-4 py-1.5 font-semibold text-accent-fg">
            ▶ Run query
          </button>
          {(EXAMPLES[table.name] ?? []).map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                setSql(ex);
                run(ex);
              }}
              className="max-w-full truncate rounded-md border border-line px-2 py-1 font-code text-xs hover:bg-surface-2"
              title={ex}
            >
              {ex}
            </button>
          ))}
        </div>
        <div role="status" aria-live="polite">
          {error && <p className="rounded-md border border-bad/50 bg-bad/10 p-3 text-sm text-bad">{error}</p>}
          {result && (
            <DataTable
              caption={`Result: ${result.rows.length} record${result.rows.length === 1 ? '' : 's'}`}
              columns={result.columns}
              rows={result.rows.map((r) => r.map((c, i) => formatCell(c, result.types[i])))}
              maxHeight="20rem"
            />
          )}
        </div>
        <p className="text-xs text-muted">
          0478 SQL: SELECT (fields, *, SUM, COUNT) · FROM · WHERE with = &lt; &lt;= &gt; &gt;= &lt;&gt; and AND / OR · ORDER BY … ASC / DESC. Text values go in quotes,
          dates as #DD/MM/YYYY#, Booleans as TRUE / FALSE.
        </p>
      </section>
    </div>
  );
}
