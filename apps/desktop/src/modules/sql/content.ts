import pack from '@ss/content/sql-datasets.json';
import { validateContentPack, type SqlDataset } from '@ss/question-engine';
import { makeSqlGenerators, tableFromDataset, type Table } from '@ss/sql-engine';

const parsed = validateContentPack(pack);
if (!parsed.ok) throw new Error(`Bundled SQL datasets are invalid: ${parsed.errors.join('; ')}`);

export const SQL_TABLES: readonly Table[] = parsed.pack.items
  .filter((i): i is SqlDataset => i.kind === 'sql-dataset')
  .map(tableFromDataset);

export const SQL_GENERATORS = makeSqlGenerators(SQL_TABLES);
