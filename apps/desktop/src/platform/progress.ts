import { isTauri } from '@tauri-apps/api/core';

/**
 * Attempt history and mastery, stored in SQLite (tauri-plugin-sql).
 * The schema lives in src-tauri/migrations and is applied by the Rust side on load.
 */

export type Mode = 'explore' | 'practise' | 'challenge';

export interface NewAttempt {
  profileId: string;
  moduleId: string;
  syllabusRef: string;
  mode: Mode;
  generatorId: string;
  seed: number;
  score: number;
  maxScore: number;
  durationMs: number;
}

export interface Attempt extends NewAttempt {
  id: number;
  /** ISO 8601, UTC. */
  createdAt: string;
}

export interface Mastery {
  syllabusRef: string;
  attempts: number;
  score: number;
  maxScore: number;
  /** 0–100, rounded. */
  percent: number;
}

export interface ProgressStore {
  record(attempt: NewAttempt): Promise<void>;
  attempts(profileId: string): Promise<Attempt[]>;
  /** Every learner's attempts on this computer, oldest first (for the teacher's export). */
  allAttempts(): Promise<Attempt[]>;
  deleteForProfile(profileId: string): Promise<void>;
}

/** Mastery per syllabus reference, sorted in syllabus order (1.1.2 before 1.1.10). */
export function masteryByRef(attempts: readonly Attempt[]): Mastery[] {
  const byRef = new Map<string, Mastery>();
  for (const a of attempts) {
    const m = byRef.get(a.syllabusRef) ?? { syllabusRef: a.syllabusRef, attempts: 0, score: 0, maxScore: 0, percent: 0 };
    m.attempts += 1;
    m.score += a.score;
    m.maxScore += a.maxScore;
    byRef.set(a.syllabusRef, m);
  }
  return [...byRef.values()]
    .map((m) => ({ ...m, percent: m.maxScore === 0 ? 0 : Math.round((100 * m.score) / m.maxScore) }))
    .sort((a, b) => a.syllabusRef.localeCompare(b.syllabusRef, 'en', { numeric: true }));
}

let storePromise: Promise<ProgressStore> | undefined;

export function progressStore(): Promise<ProgressStore> {
  storePromise ??= isTauri() ? openSqliteStore() : Promise.resolve(createMemoryStore());
  return storePromise;
}

interface AttemptRow {
  id: number;
  profile_id: string;
  module_id: string;
  syllabus_ref: string;
  mode: Mode;
  generator_id: string;
  seed: number;
  score: number;
  max_score: number;
  duration_ms: number;
  created_at: string;
}

async function openSqliteStore(): Promise<ProgressStore> {
  const { default: Database } = await import('@tauri-apps/plugin-sql');
  const db = await Database.load('sqlite:progress.db');
  return {
    async record(a) {
      await db.execute(
        `INSERT INTO attempts
           (profile_id, module_id, syllabus_ref, mode, generator_id, seed, score, max_score, duration_ms, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [a.profileId, a.moduleId, a.syllabusRef, a.mode, a.generatorId, a.seed, a.score, a.maxScore, a.durationMs, new Date().toISOString()],
      );
    },
    async attempts(profileId) {
      const rows = await db.select<AttemptRow[]>(
        'SELECT * FROM attempts WHERE profile_id = $1 ORDER BY created_at',
        [profileId],
      );
      return rows.map(fromRow);
    },
    async allAttempts() {
      return (await db.select<AttemptRow[]>('SELECT * FROM attempts ORDER BY created_at')).map(fromRow);
    },
    async deleteForProfile(profileId) {
      await db.execute('DELETE FROM attempts WHERE profile_id = $1', [profileId]);
    },
  };
}

function fromRow(r: AttemptRow): Attempt {
  return {
    id: r.id,
    profileId: r.profile_id,
    moduleId: r.module_id,
    syllabusRef: r.syllabus_ref,
    mode: r.mode,
    generatorId: r.generator_id,
    seed: r.seed,
    score: r.score,
    maxScore: r.max_score,
    durationMs: r.duration_ms,
    createdAt: r.created_at,
  };
}

/** Browser fallback for `pnpm dev:web` and tests: lives for the page session only. */
export function createMemoryStore(): ProgressStore {
  const rows: Attempt[] = [];
  return {
    async record(a) {
      rows.push({ ...a, id: rows.length + 1, createdAt: new Date().toISOString() });
    },
    async attempts(profileId) {
      return rows.filter((r) => r.profileId === profileId);
    },
    async allAttempts() {
      return [...rows];
    },
    async deleteForProfile(profileId) {
      for (let i = rows.length - 1; i >= 0; i--) if (rows[i]?.profileId === profileId) rows.splice(i, 1);
    },
  };
}
