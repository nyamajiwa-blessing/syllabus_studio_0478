/**
 * Parser for the SQL used in 0478 (syllabus 9.4):
 *
 *   SELECT <field list | * | SUM(field) | COUNT(field | *)>
 *   FROM <table>
 *   [WHERE <condition> {AND | OR <condition>}]     comparisons: = < <= > >= <>
 *   [ORDER BY <field> [ASC | DESC | ASCENDING | DESCENDING]]
 *
 * Anything else gets an error that says what 0478 does include, rather than a generic syntax error.
 */

export type CompareOp = '=' | '<>' | '<' | '<=' | '>' | '>=';

export type Literal =
  | { kind: 'number'; value: number }
  | { kind: 'string'; value: string }
  | { kind: 'boolean'; value: boolean }
  /** ISO date, YYYY-MM-DD. */
  | { kind: 'date'; value: string };

export type Condition =
  | { k: 'compare'; field: string; op: CompareOp; value: Literal }
  | { k: 'and' | 'or'; left: Condition; right: Condition };

export type Selection =
  | { kind: 'all' }
  | { kind: 'fields'; fields: string[] }
  | { kind: 'sum'; field: string }
  | { kind: 'count'; field: string | '*' };

export interface Query {
  select: Selection;
  from: string;
  where?: Condition;
  orderBy?: { field: string; direction: 'ASC' | 'DESC' };
}

export class SqlError extends Error {
  constructor(
    message: string,
    /** 0-based position in the query text, when known. */
    readonly at?: number,
  ) {
    super(message);
    this.name = 'SqlError';
  }
}

const IN_SYLLABUS = 'The 0478 SQL keywords are SELECT, FROM, WHERE, ORDER BY, ASC, DESC, SUM, COUNT, AND and OR.';

/** Common SQL that isn't part of 0478, with a hint about what to use instead. */
const NOT_IN_SYLLABUS: Record<string, string> = {
  GROUP: 'GROUP BY isn’t part of 0478 SQL.',
  HAVING: 'HAVING isn’t part of 0478 SQL.',
  JOIN: '0478 databases have a single table, so JOIN isn’t needed.',
  INNER: '0478 databases have a single table, so JOIN isn’t needed.',
  LEFT: '0478 databases have a single table, so JOIN isn’t needed.',
  INSERT: 'INSERT isn’t part of 0478 SQL: 0478 only reads data with SELECT.',
  UPDATE: 'UPDATE isn’t part of 0478 SQL: 0478 only reads data with SELECT.',
  DELETE: 'DELETE isn’t part of 0478 SQL: 0478 only reads data with SELECT.',
  CREATE: 'CREATE isn’t part of 0478 SQL.',
  DROP: 'DROP isn’t part of 0478 SQL.',
  ALTER: 'ALTER isn’t part of 0478 SQL.',
  LIKE: 'LIKE isn’t part of 0478 SQL. Use = to match a value exactly.',
  IN: 'IN isn’t part of 0478 SQL. Use OR, e.g. Genre = \'Fiction\' OR Genre = \'Mystery\'.',
  BETWEEN: 'BETWEEN isn’t part of 0478 SQL. Use two conditions, e.g. Pages >= 200 AND Pages <= 300.',
  NOT: 'NOT isn’t part of 0478 SQL. Use <> for "not equal to".',
  DISTINCT: 'DISTINCT isn’t part of 0478 SQL.',
  AVG: 'AVG isn’t part of 0478 SQL. The 0478 functions are SUM and COUNT.',
  MIN: 'MIN isn’t part of 0478 SQL. The 0478 functions are SUM and COUNT.',
  MAX: 'MAX isn’t part of 0478 SQL. The 0478 functions are SUM and COUNT.',
  LIMIT: 'LIMIT isn’t part of 0478 SQL.',
  TOP: 'TOP isn’t part of 0478 SQL.',
  AS: 'AS isn’t part of 0478 SQL.',
  UNION: 'UNION isn’t part of 0478 SQL.',
  NULL: 'NULL isn’t used in 0478 SQL.',
  IS: 'IS isn’t part of 0478 SQL. Use = to compare values.',
};

const KEYWORDS = new Set(['SELECT', 'FROM', 'WHERE', 'ORDER', 'BY', 'ASC', 'DESC', 'ASCENDING', 'DESCENDING', 'SUM', 'COUNT', 'AND', 'OR', 'TRUE', 'FALSE']);

interface Tok {
  t: 'word' | 'number' | 'string' | 'date' | 'op' | 'punct' | 'end';
  text: string;
  at: number;
}

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i] as string;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (src.startsWith('--', i)) {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    const rest = src.slice(i);
    let m: RegExpMatchArray | null;
    if ((m = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/))) {
      out.push({ t: 'word', text: m[0], at: i });
    } else if ((m = rest.match(/^\d+(\.\d+)?/))) {
      out.push({ t: 'number', text: m[0], at: i });
    } else if (c === "'" || c === '"' || c === '‘' || c === '’' || c === '“' || c === '”') {
      const close = c === '‘' || c === '’' ? /['’‘]/ : c === '“' || c === '”' ? /["”“]/ : new RegExp(c);
      let j = i + 1;
      while (j < src.length && !close.test(src[j] as string)) j++;
      if (j >= src.length) throw new SqlError('This text value has no closing quote', i);
      out.push({ t: 'string', text: src.slice(i + 1, j), at: i });
      i = j + 1;
      continue;
    } else if (c === '#') {
      const j = src.indexOf('#', i + 1);
      if (j < 0) throw new SqlError('This date has no closing #', i);
      out.push({ t: 'date', text: src.slice(i + 1, j), at: i });
      i = j + 1;
      continue;
    } else if ((m = rest.match(/^(<=|>=|<>|!=|=|<|>)/))) {
      if (m[0] === '!=') throw new SqlError('Use <> for "not equal to" in SQL', i);
      out.push({ t: 'op', text: m[0], at: i });
    } else if (',()*;'.includes(c)) {
      out.push({ t: 'punct', text: c, at: i });
      m = [c] as unknown as RegExpMatchArray;
    } else {
      throw new SqlError(`Unexpected character "${c}"`, i);
    }
    i += (m as RegExpMatchArray)[0].length;
  }
  out.push({ t: 'end', text: '', at: src.length });
  return out;
}

/** Turn "2021-03-05", "05/03/2021" or "5/3/2021" into ISO YYYY-MM-DD, or null if it isn't a date. */
export function parseDate(text: string): string | null {
  const t = text.trim();
  let y: number, mo: number, d: number;
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else if ((m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function parseQuery(src: string): Query {
  const toks = tokenize(src);
  let pos = 0;
  const peek = () => toks[pos] as Tok;
  const next = () => toks[pos++] as Tok;
  const upper = (t: Tok) => (t.t === 'word' ? t.text.toUpperCase() : '');
  const isKw = (w: string) => upper(peek()) === w;
  const describe = (t: Tok) => (t.t === 'end' ? 'the end of the query' : `"${t.text}"`);

  const checkWord = (t: Tok) => {
    const hint = NOT_IN_SYLLABUS[upper(t)];
    if (hint) throw new SqlError(`${hint} ${IN_SYLLABUS}`, t.at);
  };
  const expectKw = (w: string, message: string) => {
    const t = peek();
    if (upper(t) !== w) {
      checkWord(t);
      throw new SqlError(message, t.at);
    }
    next();
  };
  const ident = (what: string): string => {
    const t = next();
    if (t.t !== 'word') throw new SqlError(`Expected ${what} but found ${describe(t)}`, t.at);
    checkWord(t);
    if (KEYWORDS.has(upper(t))) throw new SqlError(`Expected ${what} but found the keyword ${upper(t)}`, t.at);
    return t.text;
  };
  const punct = (p: string, message: string) => {
    const t = next();
    if (t.t !== 'punct' || t.text !== p) throw new SqlError(message, t.at);
  };

  const first = peek();
  checkWord(first);
  expectKw('SELECT', 'A query starts with SELECT');

  // SELECT list
  let select: Selection;
  if (peek().t === 'punct' && peek().text === '*') {
    next();
    select = { kind: 'all' };
  } else if (isKw('SUM') || isKw('COUNT')) {
    const fn = upper(next());
    punct('(', `Put the field in brackets after ${fn}, e.g. ${fn}(Price)`);
    let field: string | '*';
    if (fn === 'COUNT' && peek().t === 'punct' && peek().text === '*') {
      next();
      field = '*';
    } else field = ident('a field name');
    punct(')', `Expected ) after ${fn}(${field}`);
    if (peek().t === 'punct' && peek().text === ',') {
      throw new SqlError(`${fn} can’t be mixed with other fields in 0478 SQL (that would need GROUP BY)`, peek().at);
    }
    select = fn === 'SUM' ? { kind: 'sum', field } : { kind: 'count', field };
  } else {
    const fields = [ident('a field name, * , SUM( ) or COUNT( )')];
    while (peek().t === 'punct' && peek().text === ',') {
      next();
      if (isKw('SUM') || isKw('COUNT')) throw new SqlError(`${upper(peek())} can’t be mixed with other fields in 0478 SQL (that would need GROUP BY)`, peek().at);
      fields.push(ident('a field name'));
    }
    select = { kind: 'fields', fields };
  }

  const fromTok = peek();
  if (fromTok.t === 'word' && !KEYWORDS.has(upper(fromTok)) && !NOT_IN_SYLLABUS[upper(fromTok)]) {
    throw new SqlError(`Separate field names with commas: expected , or FROM before "${fromTok.text}"`, fromTok.at);
  }
  expectKw('FROM', `Expected FROM after the fields but found ${describe(fromTok)}`);
  const from = ident('a table name');
  if (peek().t === 'punct' && peek().text === ',') throw new SqlError('0478 queries use one table only', peek().at);

  // WHERE
  let where: Condition | undefined;
  if (isKw('WHERE')) {
    next();
    where = condition();
  }

  // ORDER BY
  let orderBy: Query['orderBy'];
  if (isKw('ORDER')) {
    next();
    expectKw('BY', 'Write ORDER BY, followed by a field name');
    const field = ident('a field name to sort by');
    let direction: 'ASC' | 'DESC' = 'ASC';
    const d = upper(peek());
    if (d === 'ASC' || d === 'ASCENDING') next();
    else if (d === 'DESC' || d === 'DESCENDING') {
      next();
      direction = 'DESC';
    }
    if (peek().t === 'punct' && peek().text === ',') throw new SqlError('In 0478 SQL, ORDER BY sorts by one field', peek().at);
    orderBy = { field, direction };
  }

  if (peek().t === 'punct' && peek().text === ';') next();
  const end = peek();
  if (end.t !== 'end') {
    checkWord(end);
    if (upper(end) === 'WHERE' && orderBy) throw new SqlError('WHERE comes before ORDER BY', end.at);
    throw new SqlError(`Unexpected ${describe(end)}`, end.at);
  }
  return { select, from, where, orderBy };

  function condition(): Condition {
    let left = conjunction();
    while (isKw('OR')) {
      next();
      left = { k: 'or', left, right: conjunction() };
    }
    return left;
  }

  function conjunction(): Condition {
    let left = comparison();
    while (isKw('AND')) {
      next();
      left = { k: 'and', left, right: comparison() };
    }
    return left;
  }

  function comparison(): Condition {
    if (peek().t === 'punct' && peek().text === '(') {
      next();
      const inner = condition();
      punct(')', 'Missing )');
      return inner;
    }
    const field = ident('a field name in the condition');
    const opTok = next();
    if (opTok.t !== 'op') {
      checkWord(opTok);
      throw new SqlError(`Expected a comparison (= < <= > >= <>) after ${field}`, opTok.at);
    }
    const v = next();
    let value: Literal;
    if (v.t === 'number') value = { kind: 'number', value: Number(v.text) };
    else if (v.t === 'string') {
      const iso = parseDate(v.text);
      value = iso && /\d/.test(v.text[0] ?? '') ? { kind: 'date', value: iso } : { kind: 'string', value: v.text };
    } else if (v.t === 'date') {
      const iso = parseDate(v.text);
      if (!iso) throw new SqlError(`"${v.text}" isn't a date: write it as #DD/MM/YYYY#`, v.at);
      value = { kind: 'date', value: iso };
    } else if (upper(v) === 'TRUE' || upper(v) === 'FALSE') value = { kind: 'boolean', value: upper(v) === 'TRUE' };
    else if (v.t === 'word' && !KEYWORDS.has(upper(v))) {
      throw new SqlError(`Put text values in quotes, e.g. ${field} = '${v.text}'`, v.at);
    } else throw new SqlError(`Expected a value after ${opTok.text} but found ${describe(v)}`, v.at);
    return { k: 'compare', field, op: opTok.text as CompareOp, value };
  }
}

const literalText = (l: Literal) =>
  l.kind === 'string' ? `'${l.value}'` : l.kind === 'boolean' ? (l.value ? 'TRUE' : 'FALSE') : l.kind === 'date' ? `#${isoToUk(l.value)}#` : String(l.value);

export function isoToUk(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Write a query in the exam's layout, one clause per line. */
export function formatQuery(q: Query): string {
  const sel =
    q.select.kind === 'all'
      ? '*'
      : q.select.kind === 'fields'
        ? q.select.fields.join(', ')
        : `${q.select.kind.toUpperCase()}(${q.select.field})`;
  const cond = (c: Condition, parent?: 'and' | 'or'): string => {
    if (c.k === 'compare') return `${c.field} ${c.op} ${literalText(c.value)}`;
    const text = `${cond(c.left, c.k)} ${c.k.toUpperCase()} ${cond(c.right, c.k)}`;
    return parent === 'and' && c.k === 'or' ? `(${text})` : text;
  };
  const lines = [`SELECT ${sel}`, `FROM ${q.from}`];
  if (q.where) lines.push(`WHERE ${cond(q.where)}`);
  if (q.orderBy) lines.push(`ORDER BY ${q.orderBy.field} ${q.orderBy.direction}`);
  return `${lines.join('\n')};`;
}
