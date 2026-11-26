# Content-pack schema (version 1)

A content pack is a JSON file of authored material that teachers import and export. The app checks every pack against the schema in [`packages/question-engine/src/content-pack.ts`](../packages/question-engine/src/content-pack.ts) before using it. Invalid packs are rejected, with a list of the problems and where each one is.

## Pack

| Field | Required | Notes |
|-------|----------|-------|
| `schemaVersion` | yes | Must be `1`. A pack from a newer schema is rejected with "update the app". |
| `id` | yes | Lowercase letters, digits, `-` and `.`, e.g. `greenfield.logic-problems` |
| `title` | yes | |
| `version` | yes | `major.minor.patch`, e.g. `1.0.0` |
| `author`, `description` | no | |
| `syllabus` | no | The syllabus the content was written for, e.g. `0478 2026-2028 v6` |
| `items` | yes | Array of items (below). Item `id`s must be unique within the pack. |

Every item has `kind`, `id` and `syllabusRefs` (one or more references such as `1.1.6` or `7.5(a)`).

## Item kinds

| `kind` | Used by | Fields |
|--------|---------|--------|
| `question` | Any module | `prompt`, `acceptedAnswers[]`, `caseSensitive` (default `false`), `marks` (default 1), `hints[]`, `workedSolution[]` |
| `trace-program` | M2 Trace Table Trainer | `title`, `source` (0478 pseudocode), `inputSets` (one list of INPUT values per run), optional `columns` |
| `sql-dataset` | M7 SQL Sandbox | `tableName`, `fields[]` of `{ name, type }` with types `text`, `character`, `boolean`, `integer`, `real`, `date/time`; optional `primaryKey`; `rows` (each row has one value per field) |
| `logic-problem` | M3 Logic Circuit Builder | `statement`, `inputs` (1–3 of `A`, `B`, `C`), `output` (default `X`), `expression`, e.g. `X = (A AND B) OR NOT C` |
| `check-digit-algorithm` | M8 Validation Lab | `name`, `weights` (repeat left to right), `modulus`, `method` (`remainder` or `complement`), optional `tenSymbol` (e.g. `X`), `dataLength` |

## Example

```json
{
  "schemaVersion": 1,
  "id": "sample.pack",
  "title": "Sample pack",
  "version": "1.0.0",
  "syllabus": "0478 2026-2028 v6",
  "items": [
    {
      "kind": "question",
      "id": "nibble",
      "syllabusRefs": ["1.1.1"],
      "prompt": "How many bits are in a nibble?",
      "acceptedAnswers": ["4", "four"]
    },
    {
      "kind": "check-digit-algorithm",
      "id": "isbn13",
      "syllabusRefs": ["2.2.3"],
      "name": "ISBN-13",
      "weights": [1, 3],
      "modulus": 10,
      "method": "complement",
      "dataLength": 12
    }
  ]
}
```

## Changing the schema

Item kinds are a first draft. Each module's phase may refine its item kind. A change that would reject existing packs needs `CONTENT_PACK_SCHEMA_VERSION` bumped and a migration from the previous version.
