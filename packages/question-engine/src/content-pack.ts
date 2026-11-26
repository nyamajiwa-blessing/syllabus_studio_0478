import { z } from 'zod';

/**
 * Content packs: JSON files of teacher-authored material, imported and exported
 * through the file dialog. See docs/content-pack-schema.md.
 *
 * Bump CONTENT_PACK_SCHEMA_VERSION on any breaking change and add a migration.
 */
export const CONTENT_PACK_SCHEMA_VERSION = 1;

const id = z
  .string()
  .regex(/^[a-z0-9]+(?:[-.][a-z0-9]+)*$/, 'Use lowercase letters, digits, "-" and "." only');

const syllabusRef = z
  .string()
  .regex(/^\d+(?:\.\d+)*(?:\([a-z]\))*$/, 'Expected a syllabus reference such as 1.1.6 or 7.5(a)');

const base = {
  id,
  syllabusRefs: z.array(syllabusRef).min(1),
};

/** Short-answer question with one or more accepted answers. */
export const authoredQuestionSchema = z.object({
  ...base,
  kind: z.literal('question'),
  prompt: z.string().min(1),
  acceptedAnswers: z.array(z.string().min(1)).min(1),
  caseSensitive: z.boolean().default(false),
  marks: z.number().int().positive().default(1),
  hints: z.array(z.string()).default([]),
  workedSolution: z.array(z.string()).default([]),
});

/** A pseudocode program for the Trace Table Trainer (M2). */
export const traceProgramSchema = z.object({
  ...base,
  kind: z.literal('trace-program'),
  title: z.string().min(1),
  source: z.string().min(1),
  /** One list of INPUT values per run. */
  inputSets: z.array(z.array(z.string())).default([[]]),
  /** Column order for the trace table; generated from the program when omitted. */
  columns: z.array(z.string()).optional(),
});

/** Field data types from syllabus 9.2. */
export const sqlFieldTypeSchema = z.enum(['text', 'character', 'boolean', 'integer', 'real', 'date/time']);

/** A single-table dataset for the SQL Sandbox (M7). */
export const sqlDatasetSchema = z
  .object({
    ...base,
    kind: z.literal('sql-dataset'),
    tableName: z.string().regex(/^[A-Za-z][A-Za-z0-9]*$/, 'Table names use letters and digits only'),
    fields: z
      .array(z.object({ name: z.string().regex(/^[A-Za-z][A-Za-z0-9]*$/), type: sqlFieldTypeSchema }))
      .min(1),
    primaryKey: z.string().optional(),
    rows: z.array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()]))),
  })
  .superRefine((ds, ctx) => {
    ds.rows.forEach((row, i) => {
      if (row.length !== ds.fields.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['rows', i],
          message: `Row has ${row.length} values but the table has ${ds.fields.length} fields`,
        });
      }
    });
    if (ds.primaryKey && !ds.fields.some((f) => f.name === ds.primaryKey)) {
      ctx.addIssue({ code: 'custom', path: ['primaryKey'], message: `No field called "${ds.primaryKey}"` });
    }
  });

/** A problem statement for the Logic Circuit Builder (M3). At most three inputs, one output. */
export const logicProblemSchema = z.object({
  ...base,
  kind: z.literal('logic-problem'),
  statement: z.string().min(1),
  inputs: z.array(z.enum(['A', 'B', 'C'])).min(1).max(3),
  output: z.string().regex(/^[A-Z]$/).default('X'),
  /** Model answer, e.g. "X = (A AND B) OR NOT C". Parsed by the logic engine. */
  expression: z.string().min(1),
});

/** A weighted-modulo check-digit algorithm (2.2.3), as exam questions describe them. */
export const checkDigitAlgorithmSchema = z.object({
  ...base,
  kind: z.literal('check-digit-algorithm'),
  name: z.string().min(1),
  /** Weights applied to the data digits from left to right, repeating if shorter than the data. */
  weights: z.array(z.number().int()).min(1),
  modulus: z.number().int().min(2),
  /** "remainder": check digit = sum mod m. "complement": check digit = (m − sum mod m) mod m. */
  method: z.enum(['remainder', 'complement']),
  /** How to write a result of 10 when modulus is 11, e.g. "X". */
  tenSymbol: z.string().length(1).optional(),
  dataLength: z.number().int().positive(),
});

export const contentItemSchema = z.discriminatedUnion('kind', [
  authoredQuestionSchema,
  traceProgramSchema,
  sqlDatasetSchema,
  logicProblemSchema,
  checkDigitAlgorithmSchema,
]);

export const contentPackSchema = z
  .object({
    schemaVersion: z.literal(CONTENT_PACK_SCHEMA_VERSION),
    id,
    title: z.string().min(1),
    version: z.string().regex(/^\d+\.\d+\.\d+$/, 'Use a version like 1.0.0'),
    author: z.string().optional(),
    description: z.string().optional(),
    /** The syllabus the content was written for, e.g. "0478 2026-2028 v6". */
    syllabus: z.string().optional(),
    items: z.array(contentItemSchema),
  })
  .superRefine((pack, ctx) => {
    const seen = new Set<string>();
    pack.items.forEach((item, i) => {
      if (seen.has(item.id)) {
        ctx.addIssue({ code: 'custom', path: ['items', i, 'id'], message: `Duplicate item id "${item.id}"` });
      }
      seen.add(item.id);
    });
  });

export type ContentPack = z.infer<typeof contentPackSchema>;
export type ContentItem = z.infer<typeof contentItemSchema>;

export type ParseResult =
  | { ok: true; pack: ContentPack }
  | { ok: false; errors: string[] };

/** Validate untrusted JSON (e.g. a file a teacher picked). Never throws. */
export function parseContentPack(json: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch (e) {
    return { ok: false, errors: [`Not valid JSON: ${(e as Error).message}`] };
  }

  const version = (data as { schemaVersion?: unknown } | null)?.schemaVersion;
  if (typeof version === 'number' && version > CONTENT_PACK_SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [
        `This pack uses schema version ${version}, but this app supports up to version ${CONTENT_PACK_SCHEMA_VERSION}. Update the app to import it.`,
      ],
    };
  }

  const result = contentPackSchema.safeParse(data);
  if (result.success) return { ok: true, pack: result.data };
  return {
    ok: false,
    errors: result.error.issues.map((issue) => {
      const where = issue.path.length ? issue.path.join('.') : '(root)';
      return `${where}: ${issue.message}`;
    }),
  };
}
