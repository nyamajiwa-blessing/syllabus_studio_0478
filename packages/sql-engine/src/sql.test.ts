import pack from '@ss/content/sql-datasets.json';
import { validateContentPack, type SqlDataset } from '@ss/question-engine';
import { describe, expect, it } from 'vitest';
import {
  checkGaps,
  formatCell,
  formatQuery,
  gapTask,
  keyCheck,
  makeDatabase,
  makeSqlGenerators,
  markQuery,
  parseQuery,
  predictTask,
  runSql,
  sameCell,
  sameResults,
  tableFromDataset,
  type Table,
} from './index';

const parsed = validateContentPack(pack);
if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
const TABLES: Table[] = parsed.pack.items.filter((i): i is SqlDataset => i.kind === 'sql-dataset').map(tableFromDataset);
const db = makeDatabase(TABLES);
const run = (sql: string) => runSql(sql, db);
const cells = (sql: string) => {
  const r = run(sql);
  return r.rows.map((row) => row.map((c, i) => formatCell(c, r.types[i])));
};

describe('bundled datasets', () => {
  it('have values that match their field types and unique primary keys', () => {
    for (const t of TABLES) {
      t.rows.forEach((row) =>
        row.forEach((v, i) => {
          const type = t.fields[i]?.type;
          const ok =
            type === 'integer' ? Number.isInteger(v) :
            type === 'real' ? typeof v === 'number' :
            type === 'boolean' ? typeof v === 'boolean' :
            type === 'character' ? typeof v === 'string' && v.length === 1 :
            type === 'date/time' ? typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) :
            typeof v === 'string';
          expect(ok, `${t.name}.${t.fields[i]?.name} = ${String(v)}`).toBe(true);
        }),
      );
      expect(t.primaryKey && keyCheck(t, t.primaryKey).unique, t.name).toBe(true);
    }
  });
});

describe('the 0478 SQL subset', () => {
  it('selects fields with WHERE and ORDER BY', () => {
    expect(cells("SELECT Title, Pages FROM Books WHERE Genre = 'Fiction' ORDER BY Pages DESC;")).toEqual([
      ['River of Glass', '256'],
      ['Small Brave Things', '224'],
      ['Midnight Garden', '198'],
    ]);
  });

  it('supports *, SUM, COUNT(*) and COUNT(field)', () => {
    expect(run('SELECT * FROM Shop').columns).toHaveLength(6);
    expect(cells("SELECT SUM(Stock) FROM Shop WHERE Category = 'Drinks'")).toEqual([['69']]);
    expect(cells('SELECT COUNT(*) FROM Books WHERE Available = FALSE')).toEqual([['4']]);
    expect(run('SELECT COUNT(Title) FROM Books').columns).toEqual(['COUNT(Title)']);
  });

  it('applies AND before OR, and brackets', () => {
    const noBrackets = run("SELECT BookID FROM Books WHERE Genre = 'Mystery' OR Genre = 'Fiction' AND Pages > 250").rows.length;
    const brackets = run("SELECT BookID FROM Books WHERE (Genre = 'Mystery' OR Genre = 'Fiction') AND Pages > 250").rows.length;
    expect(noBrackets).toBe(3);
    expect(brackets).toBe(2);
  });

  it('compares dates written #DD/MM/YYYY# or as quoted ISO dates, and Booleans', () => {
    expect(run('SELECT Title FROM Books WHERE Published > #01/01/2021#').rows).toHaveLength(4);
    expect(run("SELECT Title FROM Books WHERE Published > '2021-01-01'").rows).toHaveLength(4);
    expect(run('SELECT ItemName FROM Shop WHERE Reorder = TRUE').rows).toHaveLength(5);
  });

  it('matches text without caring about case, and is case-insensitive for keywords and names', () => {
    expect(run("select title from books where genre = 'fiction' order by title asc").rows).toHaveLength(3);
  });

  it('explains SQL that is outside the syllabus', () => {
    expect(() => parseQuery('SELECT Genre, COUNT(*) FROM Books GROUP BY Genre')).toThrow(/can’t be mixed with other fields/);
    expect(() => parseQuery('SELECT Genre FROM Books GROUP BY Genre')).toThrow(/GROUP BY isn’t part of 0478/);
    expect(() => parseQuery("SELECT Title FROM Books WHERE Title LIKE 'The%'")).toThrow(/LIKE isn’t part of 0478/);
    expect(() => parseQuery('SELECT AVG(Price) FROM Books')).toThrow(/SUM and COUNT/);
    expect(() => parseQuery("DELETE FROM Books")).toThrow(/only reads data/);
    expect(() => parseQuery('SELECT Title FROM Books ORDER BY Title, Author')).toThrow(/one field/);
  });

  it('gives clear errors for common mistakes', () => {
    expect(() => parseQuery('SELECT Title Author FROM Books')).toThrow(/Separate field names with commas/);
    expect(() => parseQuery('SELECT Title FROM Books WHERE Genre = Fiction')).toThrow(/Put text values in quotes/);
    expect(() => parseQuery('SELECT Title FROM Books WHERE Pages != 3')).toThrow(/Use <>/);
    expect(() => run("SELECT Title FROM Books WHERE Pages > '300'")).toThrow(/number field/);
    expect(() => run('SELECT Title FROM Book')).toThrow(/no table called Book/);
    expect(() => run('SELECT Name FROM Books')).toThrow(/no field called Name in Books/);
    expect(() => run('SELECT SUM(Title) FROM Books')).toThrow(/SUM adds up numbers/);
  });

  it('formats queries in exam layout, and they parse back to the same query', () => {
    const q = parseQuery("select title from books where (genre='Fiction' or genre='Mystery') and pages>200 order by title desc");
    expect(formatQuery(q)).toBe("SELECT title\nFROM books\nWHERE (genre = 'Fiction' OR genre = 'Mystery') AND pages > 200\nORDER BY title DESC;");
    expect(parseQuery(formatQuery(q))).toEqual(q);
  });

  it('compares typed answers with cells like a marker', () => {
    expect(sameCell('5.0', 5)).toBe(true);
    expect(sameCell("'fiction'", 'Fiction')).toBe(true);
    expect(sameCell('14/03/2019', '2019-03-14', 'date/time')).toBe(true);
    expect(sameCell('yes', true)).toBe(true);
  });

  it('compares result sets with and without order', () => {
    const a = run('SELECT Title FROM Books ORDER BY Title ASC');
    const b = run('SELECT Title FROM Books ORDER BY Title DESC');
    expect(sameResults(a, b, false)).toBe(true);
    expect(sameResults(a, b, true)).toBe(false);
  });
});

describe('clause-by-clause marking', () => {
  const expected = parseQuery("SELECT Title, Author FROM Books WHERE Genre = 'Fiction' AND Pages > 200 ORDER BY Title ASC");

  it('gives full marks, accepting equivalent conditions and any field order', () => {
    const m = markQuery("SELECT Author, Title FROM Books WHERE Pages >= 201 AND Genre = 'fiction' ORDER BY Title", expected, db);
    expect(m.score).toBe(4);
  });

  it('marks each clause separately', () => {
    const m = markQuery("SELECT * FROM Books WHERE Genre = 'Fiction' ORDER BY Title DESC", expected, db);
    expect(m.perPartFeedback.map((p) => [p.partId, p.awarded])).toEqual([
      ['select', 0],
      ['from', 1],
      ['where', 0],
      ['order', 0],
    ]);
  });

  it('gives no marks to a query that cannot be read, with the reason', () => {
    const m = markQuery('SELECT Title Author FROM Books', expected, db);
    expect(m).toMatchObject({ score: 0, maxScore: 4 });
    expect(m.perPartFeedback[0]?.message).toMatch(/commas/);
  });
});

describe('generators and tasks', () => {
  const generators = makeSqlGenerators(TABLES);

  it('give full marks to their model answers at every difficulty', () => {
    for (const g of generators) {
      for (const d of [1, 2, 3] as const) {
        for (let seed = 1; seed <= 40; seed++) {
          const q = g.generate(seed, d);
          const response = q.parts
            ? Object.fromEntries(q.markScheme.map((m) => [m.id, m.description]))
            : q.markScheme[0]?.description;
          const m = g.mark(response, q.expected);
          expect(m.score, `${g.id} seed ${seed} d${d}: ${q.prompt}`).toBe(m.maxScore);
        }
      }
    }
  });

  it('explain a non-unique primary key choice', () => {
    const g = generators.find((x) => x.id === 'sql.primary-key')!;
    const q = g.generate(1, 1);
    const table = TABLES.find((t) => t.name === q.inputs.table)!;
    const nonUnique = table.fields.find((f) => !keyCheck(table, f.name).unique)!.name;
    expect(g.mark({ key: nonUnique }, q.expected).perPartFeedback[0]?.message).toMatch(/isn’t unique/);
  });

  it('predict-the-output tasks have 2 to 5 rows', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const t = predictTask(seed, ((seed % 3) + 1) as 1 | 2 | 3, TABLES);
      expect(t.result.rows.length).toBeGreaterThanOrEqual(2);
      expect(t.result.rows.length).toBeLessThanOrEqual(5);
    }
  });

  it('complete-the-script tasks are solved by their own answers', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const t = gapTask(seed, ((seed % 3) + 1) as 1 | 2 | 3, TABLES);
      const answers = t.segments.flatMap((s) => ('gap' in s ? [s.answer] : []));
      expect(answers.length).toBeGreaterThan(0);
      expect(checkGaps(t, answers, TABLES).correct, t.description).toBe(true);
      expect(checkGaps(t, answers.map(() => ''), TABLES).correct).toBe(false);
    }
  });
});
