import { parseContentPack, type ContentItem, type ContentPack } from '@ss/question-engine';
import { openStore } from './kv';

/**
 * Content packs imported by a teacher, stored on this computer (content.json in
 * the app data folder). They are loaded once at start-up, before the modules,
 * and their items are added to the bundled content.
 */

export interface ImportedPack {
  pack: ContentPack;
  importedAt: string;
}

const FILE = 'content.json';
const KEY = 'packs';

let loaded: ImportedPack[] = [];

/** Read the imported packs. Call once before the modules load. Packs that no longer pass the schema are skipped. */
export async function loadImportedContent(): Promise<void> {
  try {
    const store = await openStore(FILE);
    const saved = (await store.get<ImportedPack[]>(KEY)) ?? [];
    loaded = saved.filter((p) => parseContentPack(JSON.stringify(p.pack)).ok);
  } catch (e) {
    console.error('Could not load imported content packs', e);
    loaded = [];
  }
}

export function importedPacks(): readonly ImportedPack[] {
  return loaded;
}

/** Items of one kind from every imported pack. */
export function importedItems<K extends ContentItem['kind']>(kind: K): Extract<ContentItem, { kind: K }>[] {
  return loaded.flatMap((p) => p.pack.items.filter((i): i is Extract<ContentItem, { kind: K }> => i.kind === kind));
}

/** Add bundled and imported items together; imported items with a bundled item's id are left out. */
export function withImported<T extends { id: string }>(bundled: readonly T[], imported: readonly T[]): T[] {
  const ids = new Set(bundled.map((b) => b.id));
  return [...bundled, ...imported.filter((i) => !ids.has(i.id))];
}

/** Save a pack (replacing an earlier import with the same id). Takes effect when the app restarts. */
export async function saveImportedPack(pack: ContentPack): Promise<void> {
  const store = await openStore(FILE);
  const saved = ((await store.get<ImportedPack[]>(KEY)) ?? []).filter((p) => p.pack.id !== pack.id);
  await store.set(KEY, [...saved, { pack, importedAt: new Date().toISOString() }]);
}

export async function removeImportedPack(id: string): Promise<void> {
  const store = await openStore(FILE);
  const saved = (await store.get<ImportedPack[]>(KEY)) ?? [];
  await store.set(
    KEY,
    saved.filter((p) => p.pack.id !== id),
  );
}

/** Packs saved since start-up (for the teacher screen's list). */
export async function savedPacks(): Promise<ImportedPack[]> {
  const store = await openStore(FILE);
  return (await store.get<ImportedPack[]>(KEY)) ?? [];
}
