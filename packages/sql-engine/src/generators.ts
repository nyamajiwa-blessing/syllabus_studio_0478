import {
  createRng,
  type Difficulty,
  type Generator,
  type MarkResult,
  type PartFeedback,
  type Rng,
  type TableDisplay,
} from '@ss/question-engine';
import { execute, filterRows, formatCell, makeDatabase, sameResults, TYPE_LABELS, type Cell, type Database, type ResultSet, type Table } from './execute';
import { formatQuery, isoToUk, parseQuery, SqlError, type CompareOp, type Condition, type Literal, type Query } from './parse';
import type { SqlFieldType } from '@ss/question-engine';

// ---- describing tables -------------------------------------------------------------------

export function tableDisplay(t: Table, caption = `Table: ${t.name}`): TableDisplay {
  return {
    caption,
    columns: t.fields.map((f) => f.name),
    rows: t.rows.map((r) => r.map((c, i) => formatCell(c, t.fields[i]?.type))),
  };
}

export function resultDisplay(r: ResultSet, caption?: string): TableDisplay {
  return { caption, columns: r.columns, rows: r.rows.map((row) => row.map((c, i) => formatCell(c, r.types[i]))) };
}

/** Is a field a suitable primary key for this sample? Lists a repeated value if not. */
export function keyCheck(t: Table, field: string): { unique: boolean; repeated?: { value: string; count: number } } {
  const i = t.fields.findIndex((f) => f.name === field);
  const counts = new Map<string, number>();
  for (const r of t.rows) {
    const v = formatCell(r[i] ?? null, t.fields[i]?.type);
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const repeated = [...counts.entries()].find(([, n]) => n > 1);
  return repeated ? { unique: false, repeated: { value: repeated[0], count: repeated[1] } } : { unique: true };
}

// ---- random queries ----------------------------------------------------------------------

interface Spec {
  table: Table;
  fields: string[];
  conds: { field: string; type: SqlFieldType; op: CompareOp; value: Cell }[];
  joiner: 'and' | 'or';
  order?: { field: string; direction: 'ASC' | 'DESC' };
}

function literal(type: SqlFieldType, v: Cell): Literal {
  if (typeof v === 'number') return { kind: 'number', value: v };
  if (typeof v === 'boolean') return { kind: 'boolean', value: v };
  if (type === 'date/time') return { kind: 'date', value: String(v) };
  return { kind: 'string', value: String(v) };
}

function toQuery(s: Spec): Query {
  const parts = s.conds.map((c): Condition => ({ k: 'compare', field: c.field, op: c.op, value: literal(c.type, c.value) }));
  const where = parts.reduce<Condition | undefined>((acc, c) => (acc ? { k: s.joiner, left: acc, right: c } : c), undefined);
  return { select: { kind: 'fields', fields: s.fields }, from: s.table.name, where, orderBy: s.order };
}

function opsFor(type: SqlFieldType, difficulty: Difficulty): CompareOp[] {
  if (type === 'integer' || type === 'real') return difficulty === 1 ? ['>', '<'] : ['>', '<', '>=', '<=', '<>'];
  if (type === 'date/time') return ['>', '<'];
  if (type === 'boolean') return ['='];
  return difficulty === 1 ? ['='] : ['=', '<>'];
}

/** Text fields where most values are different (names, titles) make poor conditions. */
function goodConditionField(t: Table, i: number): boolean {
  const f = t.fields[i];
  if (!f || f.name === t.primaryKey) return false;
  if (f.type !== 'text' && f.type !== 'character') return true;
  return new Set(t.rows.map((r) => r[i])).size <= t.rows.length / 2;
}

function randomSpec(rng: Rng, tables: readonly Table[], difficulty: Difficulty, rows: { min: number; max: number }): Spec {
  for (let attempt = 0; attempt < 200; attempt++) {
    const table = rng.pick(tables);
    const nFields = difficulty === 1 ? rng.int(1, 2) : rng.int(2, 3);
    const fields = rng.shuffle(table.fields.map((f) => f.name)).slice(0, nFields);
    const candidates = table.fields.map((_, i) => i).filter((i) => goodConditionField(table, i));
    const nConds = difficulty === 3 ? 2 : 1;
    const conds = rng.shuffle(candidates).slice(0, nConds).map((i) => {
      const f = table.fields[i] as Table['fields'][number];
      const value = (rng.pick(table.rows)[i] ?? null) as Cell;
      return { field: f.name, type: f.type, op: rng.pick(opsFor(f.type, difficulty)), value };
    });
    const order =
      difficulty === 1 || rng.next() < 0.25 ? undefined : { field: rng.pick(fields), direction: rng.pick(['ASC', 'DESC'] as const) };
    const spec: Spec = { table, fields, conds, joiner: rng.next() < 0.6 ? 'and' : 'or', order };
    const n = filterRows(table, toQuery(spec).where).length;
    // Sorting fewer than two rows shows nothing; keep the result between the limits.
    if (n >= rows.min && n <= rows.max && (!order || n >= 2)) return spec;
  }
  throw new Error('Could not build a query with the requested number of rows');
}

const listJoin = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

function describeCondition(c: Spec['conds'][number]): string {
  const v = c.type === 'date/time' ? isoToUk(String(c.value)) : typeof c.value === 'boolean' ? (c.value ? 'TRUE' : 'FALSE') : String(c.value);
  if (c.type === 'integer' || c.type === 'real') {
    const phrase: Record<CompareOp, string> = { '>': `more than ${v}`, '<': `less than ${v}`, '>=': `${v} or more`, '<=': `${v} or less`, '=': `equal to ${v}`, '<>': `not equal to ${v}` };
    return `${c.field} is ${phrase[c.op]}`;
  }
  if (c.type === 'date/time') return `${c.field} is ${c.op === '>' ? 'after' : 'before'} ${v}`;
  if (c.type === 'boolean') return `${c.field} is ${v}`;
  return `${c.field} is ${c.op === '<>' ? 'not ' : ''}'${v}'`;
}

function describeSpec(s: Spec): string {
  const conds = s.conds.map(describeCondition).join(s.joiner === 'and' ? ' and ' : ' or ');
  const sort = s.order ? ` Sort the results by ${s.order.field} in ${s.order.direction === 'ASC' ? 'ascending' : 'descending'} order.` : '';
  return `Write an SQL query to show the ${listJoin(s.fields)} field${s.fields.length > 1 ? 's' : ''} from the ${s.table.name} table, for the records where ${conds}.${sort}`;
}

// ---- clause-by-clause marking ------------------------------------------------------------

const lower = (xs: readonly string[]) => xs.map((x) => x.toLowerCase());

/**
 * Mark a query the way a mark scheme does, one mark per clause: SELECT (the right
 * fields), FROM (the right table), WHERE (picks out the same records), and ORDER BY
 * when sorting is asked for. Different but equivalent conditions still get the mark.
 */
export function markQuery(sql: string, expected: Query, db: Database): MarkResult {
  const parts: PartFeedback[] = [];
  const push = (partId: string, ok: boolean, message: string) => parts.push({ partId, awarded: ok ? 1 : 0, max: 1, message });
  const total = (): MarkResult => ({ score: parts.reduce((s, p) => s + p.awarded, 0), maxScore: parts.reduce((s, p) => s + p.max, 0), perPartFeedback: parts });
  const clauses = expected.orderBy ? ['select', 'from', 'where', 'order'] : ['select', 'from', 'where'];

  let q: Query;
  try {
    q = parseQuery(sql);
  } catch (e) {
    if (!(e instanceof SqlError)) throw e;
    return {
      score: 0,
      maxScore: clauses.length,
      perPartFeedback: [{ partId: 'sql', awarded: 0, max: clauses.length, message: `The query can't be run: ${e.message}` }],
    };
  }
  const table = db.get(expected.from.toLowerCase()) as Table;
  const want = expected.select.kind === 'fields' ? expected.select.fields : [];

  if (q.select.kind === 'fields') {
    const got = lower(q.select.fields);
    const ok = got.length === want.length && lower(want).every((f) => got.includes(f));
    push('select', ok, ok ? 'SELECT: the right fields.' : `SELECT: show ${listJoin(want)}${got.length ? `, not ${q.select.fields.join(', ')}` : ''}.`);
  } else {
    push('select', false, q.select.kind === 'all' ? `SELECT: * shows every field; the question asks for ${listJoin(want)}.` : `SELECT: the question asks for the fields ${listJoin(want)}, not ${q.select.kind.toUpperCase()}.`);
  }

  const rightTable = q.from.toLowerCase() === expected.from.toLowerCase();
  push('from', rightTable, rightTable ? 'FROM: the right table.' : `FROM: the data is in the ${expected.from} table.`);

  try {
    const mine = filterRows(table, q.where).join(',');
    const theirs = filterRows(table, expected.where).join(',');
    const ok = rightTable && mine === theirs;
    push('where', ok, ok ? 'WHERE: picks out exactly the right records.' : !q.where ? 'WHERE: a condition is needed to pick out the right records.' : 'WHERE: this condition picks out different records. Check each field, comparison and value.');
  } catch (e) {
    if (!(e instanceof SqlError)) throw e;
    push('where', false, `WHERE: ${e.message}`);
  }

  if (expected.orderBy) {
    const o = q.orderBy;
    const ok = !!o && o.field.toLowerCase() === expected.orderBy.field.toLowerCase() && o.direction === expected.orderBy.direction;
    push(
      'order',
      ok,
      ok
        ? 'ORDER BY: sorted correctly.'
        : `ORDER BY: sort by ${expected.orderBy.field} ${expected.orderBy.direction === 'ASC' ? 'ASC (ascending)' : 'DESC (descending)'}.`,
    );
  }
  return total();
}

// ---- question generators ------------------------------------------------------------------

export interface WriteQueryExpected {
  query: Query;
}

function answerResult(parts: PartFeedback[]): MarkResult {
  return { score: parts.reduce((s, p) => s + p.awarded, 0), maxScore: parts.reduce((s, p) => s + p.max, 0), perPartFeedback: parts };
}

/** Question generators for M7, built over a set of tables (the bundled datasets, or a teacher's). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function makeSqlGenerators(tables: readonly Table[]): Generator<any, any>[] {
  const db = makeDatabase(tables);
  // Tables big enough to query (the design-only tables are small).
  const queryTables = tables.filter((t) => t.rows.length >= 10);

  const writeQuery: Generator<WriteQueryExpected, Record<string, string>> = {
    id: 'sql.write-query',
    title: 'Writing SQL queries',
    syllabusRefs: ['9.4'],
    generate(seed, difficulty) {
      const spec = randomSpec(createRng(seed), queryTables, difficulty, { min: 1, max: 10 });
      const query = toQuery(spec);
      const result = execute(query, db);
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '9.4',
        prompt: describeSpec(spec),
        tables: [tableDisplay(spec.table)],
        parts: [{ id: 'sql', label: 'Your SQL', kind: 'code' }],
        inputs: { table: spec.table.name },
        expected: { query },
        markScheme: [{ id: 'sql', description: formatQuery(query).replace(/\n/g, ' '), marks: query.orderBy ? 4 : 3 }],
        hints: [
          'Start with SELECT and the field names, separated by commas.',
          'Then FROM and the table name, then WHERE and the condition. Text values go in quotes; numbers don’t.',
          ...(query.orderBy ? ['End with ORDER BY, the field, and ASC or DESC.'] : []),
        ],
        workedSolution: [
          `SELECT ${spec.fields.join(', ')}: the fields to show.`,
          `FROM ${spec.table.name}: the table the data is in.`,
          `WHERE …: the condition, ${spec.conds.map(describeCondition).join(` ${spec.joiner.toUpperCase()} `)}.`,
          ...(spec.order ? [`ORDER BY ${spec.order.field} ${spec.order.direction}: the sort order.`] : []),
          `Full query: ${formatQuery(query).replace(/\n/g, ' ')}`,
          `It returns ${result.rows.length} record${result.rows.length === 1 ? '' : 's'}.`,
        ],
      };
    },
    mark(response, e) {
      return markQuery(response.sql ?? '', e.query, db);
    },
  };

  const predictAggregate: Generator<{ value: number }, string> = {
    id: 'sql.predict-aggregate',
    title: 'Output of SUM and COUNT',
    syllabusRefs: ['9.4'],
    generate(seed, difficulty) {
      const rng = createRng(seed);
      const spec = randomSpec(rng, queryTables, difficulty, { min: 1, max: 8 });
      const numeric = spec.table.fields.filter((f) => f.type === 'integer' || f.type === 'real');
      const useSum = numeric.length > 0 && rng.next() < 0.5;
      const field = useSum ? rng.pick(numeric).name : '*';
      const query: Query = { ...toQuery(spec), select: useSum ? { kind: 'sum', field } : { kind: 'count', field: '*' }, orderBy: undefined };
      const result = execute(query, db);
      const value = Number(result.rows[0]?.[0] ?? 0);
      const matching = result.sourceRows.map((r) => spec.table.rows[r]);
      const idField = spec.table.primaryKey ?? spec.table.fields[0]?.name ?? '';
      const idIndex = spec.table.fields.findIndex((f) => f.name === idField);
      const fIndex = spec.table.fields.findIndex((f) => f.name === field);
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '9.4',
        prompt: 'What is output by this SQL query?',
        display: formatQuery(query),
        tables: [tableDisplay(spec.table)],
        inputs: { table: spec.table.name },
        expected: { value },
        markScheme: [{ id: 'answer', description: String(value), marks: 1 }],
        hints: [
          'First find the records that meet the WHERE condition.',
          useSum ? `Then add up their ${field} values.` : 'Then count them.',
        ],
        workedSolution: [
          `Records that meet the condition: ${matching.map((r) => r?.[idIndex]).join(', ') || 'none'}.`,
          useSum
            ? `Add their ${field} values: ${matching.map((r) => formatCell(r?.[fIndex] ?? null)).join(' + ') || '0'} = ${value}.`
            : `There ${value === 1 ? 'is 1 record' : `are ${value} records`}, so the output is ${value}.`,
        ],
      };
    },
    mark(response, e) {
      const n = Number(response.trim());
      const ok = response.trim() !== '' && Math.abs(n - e.value) < 1e-9;
      return answerResult([{ partId: 'answer', awarded: ok ? 1 : 0, max: 1, message: ok ? 'Correct.' : `Not quite: the output is ${e.value}.` }]);
    },
  };

  const designTables = tables.filter((t) => t.description);
  const typeOptions = Object.values(TYPE_LABELS);

  const dataType: Generator<{ type: SqlFieldType; field: string; table: string }, Record<string, string>> = {
    id: 'sql.data-type',
    title: 'Choosing data types',
    syllabusRefs: ['9.2'],
    generate(seed, difficulty) {
      const rng = createRng(seed);
      const table = rng.pick(designTables);
      const pool = table.fields.filter((f) => difficulty > 1 || f.type !== 'character');
      const field = rng.pick(pool);
      const i = table.fields.indexOf(field);
      const samples = [...new Set(table.rows.map((r) => formatCell(r[i] ?? null, field.type)))].slice(0, 4);
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '9.2',
        prompt: `${table.description} Which data type is most suitable for the field ${field.name}? Example values: ${samples.join(', ')}.`,
        parts: [{ id: 'type', label: `Data type for ${field.name}`, kind: 'choice', options: typeOptions }],
        inputs: { table: table.name, field: field.name },
        expected: { type: field.type, field: field.name, table: table.name },
        markScheme: [{ id: 'type', description: TYPE_LABELS[field.type], marks: 1 }],
        hints: ['Whole numbers: Integer. Numbers with a decimal point: Real. One letter or symbol: Character.', 'Codes and phone numbers are Text: they may contain letters, spaces or leading zeros, and you never do arithmetic on them.'],
        workedSolution: [typeReason(field.name, field.type)],
      };
    },
    mark(response, e) {
      const chosen = response.type ?? '';
      const ok = chosen === TYPE_LABELS[e.type];
      return answerResult([{ partId: 'type', awarded: ok ? 1 : 0, max: 1, message: ok ? `Correct: ${typeReason(e.field, e.type)}` : `${chosen ? `Not ${chosen}. ` : ''}${typeReason(e.field, e.type)}` }]);
    },
  };

  const primaryKey: Generator<{ key: string; table: string }, Record<string, string>> = {
    id: 'sql.primary-key',
    title: 'Choosing a primary key',
    syllabusRefs: ['9.3'],
    generate(seed, difficulty) {
      const table = createRng(seed).pick(tables.filter((t) => t.primaryKey));
      const key = table.primaryKey as string;
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '9.3',
        prompt: `Which field is the most suitable primary key for the ${table.name} table?`,
        tables: [tableDisplay(table)],
        parts: [{ id: 'key', label: 'Primary key', kind: 'choice', options: table.fields.map((f) => f.name) }],
        inputs: { table: table.name },
        expected: { key, table: table.name },
        markScheme: [{ id: 'key', description: key, marks: 1 }],
        hints: ['A primary key must be different for every record, now and in future.'],
        workedSolution: [`${key} is unique for every record: no two records can ever share it, so it identifies each record.`],
      };
    },
    mark(response, e) {
      const chosen = response.key ?? '';
      if (chosen === e.key) return answerResult([{ partId: 'key', awarded: 1, max: 1, message: `Correct: ${e.key} is unique for every record.` }]);
      const t = tables.find((x) => x.name === e.table) as Table;
      const check = chosen ? keyCheck(t, chosen) : null;
      const why = !chosen
        ? 'Choose a field.'
        : check && !check.unique
          ? `${chosen} isn’t unique: “${check.repeated?.value}” appears ${check.repeated?.count} times.`
          : `${chosen} happens to be different in this sample, but two records could share it in future.`;
      return answerResult([{ partId: 'key', awarded: 0, max: 1, message: `${why} ${e.key} is the primary key: it is unique for every record.` }]);
    },
  };

  const recordsFields: Generator<{ records: number; fields: number }, Record<string, string>> = {
    id: 'sql.records-fields',
    title: 'Records and fields',
    syllabusRefs: ['9.1'],
    generate(seed, difficulty) {
      const table = createRng(seed).pick(tables);
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '9.1',
        prompt: `How many records and how many fields are there in the ${table.name} table?`,
        tables: [tableDisplay(table)],
        parts: [
          { id: 'records', label: 'Records', kind: 'text' },
          { id: 'fields', label: 'Fields', kind: 'text' },
        ],
        inputs: { table: table.name },
        expected: { records: table.rows.length, fields: table.fields.length },
        markScheme: [
          { id: 'records', description: String(table.rows.length), marks: 1 },
          { id: 'fields', description: String(table.fields.length), marks: 1 },
        ],
        hints: ['A record is one row: all the data about one item.', 'A field is one column: one piece of data about every item.'],
        workedSolution: [`Each row is a record: ${table.rows.length} records.`, `Each column is a field: ${table.fields.length} fields (${table.fields.map((f) => f.name).join(', ')}).`],
      };
    },
    mark(response, e) {
      const part = (id: 'records' | 'fields', word: string) => {
        const ok = Number((response[id] ?? '').trim()) === e[id] && (response[id] ?? '').trim() !== '';
        return { partId: id, awarded: ok ? 1 : 0, max: 1, message: ok ? `${word}: correct.` : `${word}: there are ${e[id]}. ${id === 'records' ? 'Count the rows.' : 'Count the columns.'}` };
      };
      return answerResult([part('records', 'Records'), part('fields', 'Fields')]);
    },
  };

  return [recordsFields, dataType, primaryKey, writeQuery, predictAggregate];
}

export function typeReason(field: string, type: SqlFieldType): string {
  switch (type) {
    case 'integer':
      return `${field} holds whole numbers, so Integer.`;
    case 'real':
      return `${field} holds numbers with decimal parts, so Real.`;
    case 'boolean':
      return `${field} can only be true or false, so Boolean.`;
    case 'character':
      return `${field} holds a single character, so Character.`;
    case 'date/time':
      return `${field} holds dates, so Date/Time.`;
    default:
      return `${field} holds text (letters, digits or symbols, such as names, codes or phone numbers), so Text/Alphanumeric.`;
  }
}

// ---- practice tasks: predict the output, complete the script --------------------------------

export interface PredictTask {
  table: Table;
  sql: string;
  query: Query;
  result: ResultSet;
}

/** A query whose output (2 to 5 rows) the learner writes into a grid. */
export function predictTask(seed: number, difficulty: Difficulty, tables: readonly Table[]): PredictTask {
  const db = makeDatabase(tables);
  const spec = randomSpec(createRng(seed), tables.filter((t) => t.rows.length >= 10), difficulty, { min: 2, max: 5 });
  const query = toQuery(spec);
  return { table: spec.table, sql: formatQuery(query), query, result: execute(query, db) };
}

export type Segment = { text: string } | { gap: number; answer: string };

export interface GapTask {
  table: Table;
  description: string;
  segments: Segment[];
  query: Query;
  result: ResultSet;
  ordered: boolean;
}

/** A query with some words blanked out; the learner fills the gaps to give the target output. */
export function gapTask(seed: number, difficulty: Difficulty, tables: readonly Table[]): GapTask {
  const rng = createRng(seed);
  const db = makeDatabase(tables);
  const spec = randomSpec(rng, tables.filter((t) => t.rows.length >= 10), difficulty, { min: 1, max: 8 });
  const query = toQuery(spec);
  // Quoted text and #dates# stay whole, so 'Science Fiction' is one gap.
  const tokens = formatQuery(query).split(/('[^']*'|#[^#]*#|\s+|,|;|\(|\))/).filter((t) => t !== '');
  // Anything except whitespace and punctuation can be a gap, apart from the opening SELECT.
  const candidates = tokens.map((_, i) => i).filter((i) => i > 0 && !/^(\s+|,|;|\(|\))$/.test(tokens[i] as string) && tokens[i] !== 'BY');
  const nGaps = Math.min(candidates.length, difficulty + 1);
  const chosen = new Set(rng.shuffle(candidates).slice(0, nGaps));
  let n = 0;
  const segments: Segment[] = tokens.map((t, i) => (chosen.has(i) ? { gap: n++, answer: t } : { text: t }));
  return { table: spec.table, description: describeSpec(spec), segments, query, result: execute(query, db), ordered: !!query.orderBy };
}

/** Fill the gaps, run the query, and compare with the target. */
export function checkGaps(task: GapTask, answers: readonly string[], tables: readonly Table[]): { correct: boolean; error?: string; result?: ResultSet; sql: string } {
  const sql = task.segments.map((s) => ('text' in s ? s.text : (answers[s.gap] ?? '').trim() || '___')).join('');
  try {
    const result = runOn(sql, tables);
    return { correct: sameResults(result, task.result, task.ordered), result, sql };
  } catch (e) {
    if (e instanceof SqlError) return { correct: false, error: e.message, sql };
    throw e;
  }
}

function runOn(sql: string, tables: readonly Table[]): ResultSet {
  return execute(parseQuery(sql), makeDatabase(tables));
}
