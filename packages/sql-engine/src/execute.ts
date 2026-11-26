import type { SqlDataset, SqlFieldType } from '@ss/question-engine';
import { isoToUk, parseQuery, SqlError, type CompareOp, type Condition, type Literal, type Query } from './parse';

export type Cell = string | number | boolean | null;

export interface Table {
  name: string;
  description?: string;
  fields: { name: string; type: SqlFieldType }[];
  primaryKey?: string;
  rows: Cell[][];
}

export interface ResultSet {
  columns: string[];
  /** Type of each column, for formatting. */
  types: SqlFieldType[];
  rows: Cell[][];
  /** The rows of the table that met the WHERE condition (indexes into the table), in output order. */
  sourceRows: number[];
}

export type Database = ReadonlyMap<string, Table>;

export function tableFromDataset(d: SqlDataset): Table {
  return { name: d.tableName, description: d.description, fields: d.fields, primaryKey: d.primaryKey, rows: d.rows };
}

export function makeDatabase(tables: readonly Table[]): Database {
  return new Map(tables.map((t) => [t.name.toLowerCase(), t]));
}

export const TYPE_LABELS: Record<SqlFieldType, string> = {
  text: 'Text/Alphanumeric',
  character: 'Character',
  boolean: 'Boolean',
  integer: 'Integer',
  real: 'Real',
  'date/time': 'Date/Time',
};

/** How a cell is shown: dates as DD/MM/YYYY, Booleans as TRUE/FALSE. */
export function formatCell(value: Cell, type?: SqlFieldType): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (type === 'date/time' && typeof value === 'string') return isoToUk(value);
  return String(value);
}

function findTable(db: Database, name: string): Table {
  const t = db.get(name.toLowerCase());
  if (!t) {
    const names = [...db.values()].map((x) => x.name).join(', ');
    throw new SqlError(`There is no table called ${name}. ${db.size === 1 ? 'The table is' : 'The tables are'} ${names}.`);
  }
  return t;
}

function fieldIndex(t: Table, name: string): number {
  const i = t.fields.findIndex((f) => f.name.toLowerCase() === name.toLowerCase());
  if (i < 0) throw new SqlError(`There is no field called ${name} in ${t.name}. Its fields are ${t.fields.map((f) => f.name).join(', ')}.`);
  return i;
}

function literalFor(field: { name: string; type: SqlFieldType }, lit: Literal): Cell {
  const { name, type } = field;
  switch (type) {
    case 'integer':
    case 'real':
      if (lit.kind !== 'number') throw new SqlError(`${name} is a number field, so compare it to a number without quotes, e.g. ${name} > 10`);
      return lit.value;
    case 'boolean':
      if (lit.kind !== 'boolean') throw new SqlError(`${name} is a Boolean field, so compare it to TRUE or FALSE`);
      return lit.value;
    case 'date/time':
      if (lit.kind !== 'date') throw new SqlError(`${name} is a date field, so compare it to a date, e.g. ${name} > #01/01/2020#`);
      return lit.value;
    default:
      if (lit.kind === 'number') throw new SqlError(`${name} is a text field, so put the value in quotes, e.g. ${name} = '${lit.value}'`);
      if (lit.kind === 'boolean') throw new SqlError(`${name} is a text field, not a Boolean`);
      return lit.value;
  }
}

function compare(a: Cell, op: CompareOp, b: Cell): boolean {
  if (a === null || b === null) return false;
  let x: Cell = a;
  let y: Cell = b;
  // Text comparisons ignore case, as in most database software.
  if (typeof x === 'string' && typeof y === 'string') {
    x = x.toLowerCase();
    y = y.toLowerCase();
  }
  switch (op) {
    case '=':
      return x === y;
    case '<>':
      return x !== y;
    case '<':
      return x < y;
    case '<=':
      return x <= y;
    case '>':
      return x > y;
    case '>=':
      return x >= y;
  }
}

function test(t: Table, c: Condition, row: readonly Cell[]): boolean {
  if (c.k !== 'compare') return c.k === 'and' ? test(t, c.left, row) && test(t, c.right, row) : test(t, c.left, row) || test(t, c.right, row);
  const i = fieldIndex(t, c.field);
  return compare(row[i] ?? null, c.op, literalFor(t.fields[i] as Table['fields'][number], c.value));
}

/** Rows (by index) that meet the condition, in table order. Checks every field and value even if no rows exist. */
export function filterRows(t: Table, where?: Condition): number[] {
  if (where) {
    // Validate the whole condition once, so errors show even for an empty table.
    const validate = (c: Condition) => {
      if (c.k === 'compare') literalFor(t.fields[fieldIndex(t, c.field)] as Table['fields'][number], c.value);
      else {
        validate(c.left);
        validate(c.right);
      }
    };
    validate(where);
  }
  return t.rows.flatMap((row, i) => (!where || test(t, where, row) ? [i] : []));
}

export function execute(q: Query, db: Database): ResultSet {
  const t = findTable(db, q.from);
  let indexes = filterRows(t, q.where);

  if (q.orderBy) {
    const f = fieldIndex(t, q.orderBy.field);
    const dir = q.orderBy.direction === 'DESC' ? -1 : 1;
    const key = (r: number) => {
      const v = t.rows[r]?.[f] ?? null;
      return typeof v === 'string' ? v.toLowerCase() : v;
    };
    indexes = [...indexes].sort((a, b) => {
      const x = key(a);
      const y = key(b);
      if (x === y) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      return (x < y ? -1 : 1) * dir;
    });
  }

  const sel = q.select;
  if (sel.kind === 'sum') {
    const f = fieldIndex(t, sel.field);
    const field = t.fields[f] as Table['fields'][number];
    if (field.type !== 'integer' && field.type !== 'real') {
      throw new SqlError(`SUM adds up numbers, but ${field.name} is a ${TYPE_LABELS[field.type]} field`);
    }
    const total = indexes.reduce((s, r) => s + Number(t.rows[r]?.[f] ?? 0), 0);
    return { columns: [`SUM(${field.name})`], types: [field.type], rows: [[Math.round(total * 1e6) / 1e6]], sourceRows: indexes };
  }
  if (sel.kind === 'count') {
    const n = sel.field === '*' ? indexes.length : indexes.filter((r) => (t.rows[r]?.[fieldIndex(t, sel.field as string)] ?? null) !== null).length;
    const name = sel.field === '*' ? '*' : (t.fields[fieldIndex(t, sel.field)]?.name ?? sel.field);
    return { columns: [`COUNT(${name})`], types: ['integer'], rows: [[n]], sourceRows: indexes };
  }

  const cols = sel.kind === 'all' ? t.fields.map((_, i) => i) : sel.fields.map((f) => fieldIndex(t, f));
  return {
    columns: cols.map((i) => t.fields[i]?.name ?? ''),
    types: cols.map((i) => t.fields[i]?.type ?? 'text'),
    rows: indexes.map((r) => cols.map((i) => t.rows[r]?.[i] ?? null)),
    sourceRows: indexes,
  };
}

/** Parse and run SQL text. */
export function runSql(sql: string, db: Database): ResultSet {
  return execute(parseQuery(sql), db);
}

/**
 * Does `answer` (as typed into a results grid or text box) match a cell?
 * Numbers compare by value (5 = 5.0), text ignores case and quotes, dates accept DD/MM/YYYY or YYYY-MM-DD.
 */
export function sameCell(answer: string, value: Cell, type?: SqlFieldType): boolean {
  const a = answer.trim().replace(/^['"](.*)['"]$/, '$1');
  if (value === null) return a === '';
  if (typeof value === 'boolean') return a.toUpperCase() === (value ? 'TRUE' : 'FALSE') || a.toLowerCase() === (value ? 'yes' : 'no');
  if (typeof value === 'number') return a !== '' && !Number.isNaN(Number(a)) && Math.abs(Number(a) - value) < 1e-9;
  if (type === 'date/time') {
    const iso = a.match(/^\d{4}-\d{2}-\d{2}$/) ? a : a.replace(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/, (_, d, m, y) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`);
    return iso === value;
  }
  return a.toLowerCase() === value.toLowerCase();
}

/** Compare two result sets: same columns (by name), and the same rows (in order when `ordered`). */
export function sameResults(actual: ResultSet, expected: ResultSet, ordered: boolean): boolean {
  if (actual.columns.length !== expected.columns.length) return false;
  if (!actual.columns.every((c, i) => c.toLowerCase() === expected.columns[i]?.toLowerCase())) return false;
  if (actual.rows.length !== expected.rows.length) return false;
  const key = (r: readonly Cell[]) => JSON.stringify(r.map((c) => (typeof c === 'string' ? c.toLowerCase() : c)));
  const a = actual.rows.map(key);
  const e = expected.rows.map(key);
  if (ordered) return a.every((k, i) => k === e[i]);
  return [...a].sort().join('\n') === [...e].sort().join('\n');
}
