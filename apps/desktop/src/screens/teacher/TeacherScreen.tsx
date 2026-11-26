import checkDigits from '@ss/content/check-digits.json';
import logicProblems from '@ss/content/logic-problems.json';
import sqlDatasets from '@ss/content/sql-datasets.json';
import traceTables from '@ss/content/trace-tables.json';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { MODULES } from '../../modules/catalog';
import { importedPacks, removeImportedPack, saveImportedPack, savedPacks, type ImportedPack } from '../../platform/content';
import { openTextFile, saveTextFile } from '../../platform/files';
import { masteryByRef, progressStore, type Attempt } from '../../platform/progress';
import { checkPin, PIN_RULE, setLockSettings, setPin, teacherSettings } from '../../platform/teacher';
import { useApp, type Profile } from '../../shared/app-store';
import { toCsv } from '../../shared/csv';
import { checkPack, ITEM_KIND_NAMES, type PackCheck } from './checkPack';

const BUNDLED = [traceTables, logicProblems, sqlDatasets, checkDigits] as const;

const today = () => new Date().toISOString().slice(0, 10);
const moduleName = (id: string) => {
  const m = MODULES.find((x) => x.id === id);
  return m ? `${m.code} ${m.title}` : id;
};

function PinForm({ hasPin, onUnlock }: { hasPin: boolean; onUnlock(): void }) {
  const [pin, setPinText] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!hasPin) {
      if (!PIN_RULE.test(pin)) return setError('Use 4 to 8 digits.');
      if (pin !== confirm) return setError('The two PINs don’t match.');
      await setPin(pin);
      onUnlock();
      return;
    }
    if (await checkPin(pin)) onUnlock();
    else {
      setError('That PIN isn’t right.');
      setPinText('');
    }
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="max-w-md space-y-3 rounded-lg border border-line bg-surface p-5">
      <h2 className="text-lg font-semibold">{hasPin ? 'Enter the teacher PIN' : 'Set a teacher PIN'}</h2>
      {!hasPin && <p className="text-sm text-muted">The PIN keeps learners out of this area on shared computers. Choose 4 to 8 digits. It is stored on this computer only.</p>}
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">PIN</span>
        <input type="password" inputMode="numeric" autoComplete="off" autoFocus value={pin} onChange={(e) => setPinText(e.target.value)} className="w-40 rounded-md border border-line bg-bg px-3 py-1.5 font-code text-lg" />
      </label>
      {!hasPin && (
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">PIN again</span>
          <input type="password" inputMode="numeric" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="w-40 rounded-md border border-line bg-bg px-3 py-1.5 font-code text-lg" />
        </label>
      )}
      {error && (
        <p role="alert" className="text-bad">
          {error}
        </p>
      )}
      <button type="submit" className="rounded-md bg-accent px-4 py-1.5 font-semibold text-accent-fg">
        {hasPin ? 'Unlock' : 'Set PIN'}
      </button>
      {hasPin && <p className="text-xs text-muted">Forgotten the PIN? Close the app and delete teacher.json from the app’s data folder (see the teacher guide).</p>}
    </form>
  );
}

interface LearnerRow {
  profile: Profile;
  attempts: Attempt[];
}

function Results({ profiles }: { profiles: readonly Profile[] }) {
  const [attempts, setAttempts] = useState<Attempt[] | null>(null);
  const [className, setClassName] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    progressStore()
      .then((s) => s.allAttempts())
      .then((a) => !cancelled && setAttempts(a))
      .catch((e: unknown) => {
        console.error(e);
        if (!cancelled) setStatus('Results could not be loaded.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const classes = useMemo(() => [...new Set(profiles.map((p) => p.className).filter(Boolean))].sort(), [profiles]);
  const rows: LearnerRow[] = profiles
    .filter((p) => !className || p.className === className)
    .map((profile) => ({ profile, attempts: (attempts ?? []).filter((a) => a.profileId === profile.id) }))
    .sort((a, b) => a.profile.className.localeCompare(b.profile.className) || a.profile.name.localeCompare(b.profile.name));

  const exportSummary = async () => {
    const lines: (string | number)[][] = [['Name', 'Class', 'Syllabus reference', 'Attempts', 'Marks', 'Out of', 'Percent']];
    for (const r of rows) for (const m of masteryByRef(r.attempts)) lines.push([r.profile.name, r.profile.className, m.syllabusRef, m.attempts, m.score, m.maxScore, m.percent]);
    const where = await saveTextFile(`results-summary-${className || 'all'}-${today()}.csv`, 'CSV file', 'csv', toCsv(lines));
    if (where) setStatus(`Saved ${lines.length - 1} rows to ${where}`);
  };
  const exportAttempts = async () => {
    const lines: (string | number)[][] = [['Name', 'Class', 'Date and time (UTC)', 'Module', 'Syllabus reference', 'Mode', 'Activity', 'Set number', 'Marks', 'Out of', 'Seconds']];
    for (const r of rows)
      for (const a of r.attempts)
        lines.push([r.profile.name, r.profile.className, a.createdAt.replace('T', ' ').slice(0, 19), moduleName(a.moduleId), a.syllabusRef, a.mode, a.generatorId.replace(`${a.moduleId}:`, ''), a.seed, a.score, a.maxScore, Math.round(a.durationMs / 1000)]);
    const where = await saveTextFile(`results-attempts-${className || 'all'}-${today()}.csv`, 'CSV file', 'csv', toCsv(lines));
    if (where) setStatus(`Saved ${lines.length - 1} attempts to ${where}`);
  };

  return (
    <section aria-label="Results" className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">Results on this computer</h2>
        <label className="flex items-center gap-2 text-sm">
          Class
          <select value={className} onChange={(e) => setClassName(e.target.value)} className="rounded-md border border-line bg-surface px-2 py-1">
            <option value="">All classes</option>
            {classes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <div className="ml-auto flex flex-wrap gap-2">
          <button type="button" disabled={!attempts} onClick={() => void exportSummary()} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg disabled:opacity-40">
            Export summary (CSV)
          </button>
          <button type="button" disabled={!attempts} onClick={() => void exportAttempts()} className="rounded-md border border-line px-3 py-1.5 text-sm font-medium disabled:opacity-40">
            Export every attempt (CSV)
          </button>
        </div>
      </div>
      {status && (
        <p role="status" className="text-sm">
          {status}
        </p>
      )}
      <p className="text-sm text-muted">Learners and results are kept separately for each computer and each Windows or Linux user account. Export from each computer the class uses.</p>
      {rows.length === 0 ? (
        <p className="text-muted">No learners{className ? ` in ${className}` : ''} on this computer yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-2 text-muted">
              <tr>
                <th scope="col" className="px-3 py-1.5">
                  Learner
                </th>
                <th scope="col" className="px-3 py-1.5">
                  Class
                </th>
                <th scope="col" className="px-3 py-1.5">
                  Attempts
                </th>
                <th scope="col" className="px-3 py-1.5">
                  Marks
                </th>
                <th scope="col" className="px-3 py-1.5">
                  Weakest areas
                </th>
                <th scope="col" className="px-3 py-1.5">
                  Last active
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const marks = r.attempts.reduce((n, a) => n + a.score, 0);
                const out = r.attempts.reduce((n, a) => n + a.maxScore, 0);
                const weakest = masteryByRef(r.attempts)
                  .filter((m) => m.attempts >= 2)
                  .sort((a, b) => a.percent - b.percent)
                  .slice(0, 3);
                return (
                  <tr key={r.profile.id} className="border-t border-line">
                    <td className="px-3 py-1.5 font-medium">{r.profile.name}</td>
                    <td className="px-3 py-1.5">{r.profile.className}</td>
                    <td className="px-3 py-1.5">{r.attempts.length}</td>
                    <td className="px-3 py-1.5">{out ? `${marks} / ${out} (${Math.round((100 * marks) / out)}%)` : '—'}</td>
                    <td className="px-3 py-1.5 font-code">{weakest.length ? weakest.map((m) => `${m.syllabusRef} ${m.percent}%`).join(', ') : '—'}</td>
                    <td className="px-3 py-1.5">{r.attempts.at(-1)?.createdAt.slice(0, 10) ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ContentPacks() {
  const [saved, setSaved] = useState<ImportedPack[] | null>(null);
  const [check, setCheck] = useState<PackCheck | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const loadedIds = new Set(importedPacks().map((p) => p.pack.id));

  useEffect(() => {
    let cancelled = false;
    savedPacks()
      .then((p) => !cancelled && setSaved(p))
      .catch(() => !cancelled && setSaved([]));
    return () => {
      cancelled = true;
    };
  }, []);

  const refresh = async () => setSaved(await savedPacks());

  const importPack = async () => {
    setStatus(null);
    setCheck(null);
    try {
      const text = await openTextFile('Content pack', 'json');
      if (text === null) return;
      const result = checkPack(text);
      setCheck(result);
      if (!result.ok) return;
      await saveImportedPack(result.pack);
      await refresh();
      setChanged(true);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e));
    }
  };

  const remove = async (id: string) => {
    await removeImportedPack(id);
    await refresh();
    setChanged(true);
  };

  const exportBundled = async (index: number) => {
    const pack = BUNDLED[index];
    if (!pack) return;
    const where = await saveTextFile(`${pack.id}.json`, 'Content pack', 'json', `${JSON.stringify(pack, null, 2)}\n`);
    if (where) setStatus(`Saved to ${where}. Copy it, change the id, title and items, and import your version.`);
  };

  return (
    <section aria-label="Content packs" className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">Content packs</h2>
        <button type="button" onClick={() => void importPack()} className="ml-auto rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg">
          Import a pack…
        </button>
      </div>
      <p className="text-sm text-muted">
        Add your own trace-table programs, spot-the-bug programs, logic problems, SQL tables, check-digit methods and short-answer questions. Every item is checked before it is added: programs must run, and planted bugs must fail their tests until fixed.
      </p>
      {check && !check.ok && (
        <div role="alert" className="rounded-md border-2 border-bad bg-bad/10 p-3">
          <p className="font-semibold">The pack wasn’t imported. Problems found:</p>
          <ul className="list-disc pl-5 text-sm">
            {check.problems.slice(0, 20).map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          {check.problems.length > 20 && <p className="text-sm">…and {check.problems.length - 20} more.</p>}
        </div>
      )}
      {check?.ok && (
        <p role="status" className="text-good">
          Imported “{check.pack.title}”:{' '}
          {Object.entries(check.counts)
            .map(([k, n]) => `${n} × ${ITEM_KIND_NAMES[k as keyof typeof ITEM_KIND_NAMES]}`)
            .join(', ')}
          .
        </p>
      )}
      {changed && (
        <p className="flex flex-wrap items-center gap-2 rounded-md bg-surface-2 p-2 text-sm">
          Restart to use the change.
          <button type="button" onClick={() => location.reload()} className="rounded-md border border-line bg-surface px-3 py-1">
            Restart now
          </button>
        </p>
      )}
      {status && <p className="text-sm">{status}</p>}
      <h3 className="font-medium">Imported on this computer</h3>
      {saved?.length === 0 && <p className="text-sm text-muted">None yet.</p>}
      <ul className="space-y-1">
        {saved?.map((p) => (
          <li key={p.pack.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">{p.pack.title}</span>
            <span className="font-code text-muted">
              {p.pack.id} v{p.pack.version}
            </span>
            <span className="text-muted">
              {p.pack.items.length} items · imported {p.importedAt.slice(0, 10)}
            </span>
            {!loadedIds.has(p.pack.id) && <span className="text-warn">(after restart)</span>}
            <button type="button" onClick={() => void remove(p.pack.id)} className="ml-auto rounded-md border border-line px-2 py-0.5">
              Remove
            </button>
          </li>
        ))}
      </ul>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted">Start from a bundled pack</summary>
        <p className="mt-1 text-muted">Save a bundled pack as an example to edit. The format is described in the teacher guide.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {BUNDLED.map((p, i) => (
            <button key={p.id} type="button" onClick={() => void exportBundled(i)} className="rounded-md border border-line px-3 py-1">
              {p.title}
            </button>
          ))}
        </div>
      </details>
    </section>
  );
}

function Settings({ onLock }: { onLock(): void }) {
  const [locked, setLocked] = useState<boolean | null>(null);
  const [newPin, setNewPin] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    teacherSettings()
      .then((s) => !cancelled && setLocked(!!s.lockSettings))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  const changePin = async (e: FormEvent) => {
    e.preventDefault();
    if (!PIN_RULE.test(newPin)) return setMessage('Use 4 to 8 digits.');
    await setPin(newPin);
    setNewPin('');
    setMessage('PIN changed.');
  };
  return (
    <section aria-label="Settings" className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <h2 className="text-lg font-semibold">Settings</h2>
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          className="mt-1"
          disabled={locked === null}
          checked={!!locked}
          onChange={(e) => {
            setLocked(e.target.checked);
            void setLockSettings(e.target.checked);
          }}
        />
        <span>
          Lock learner settings
          <span className="block text-sm text-muted">Learners can’t change the trace-table marking options (M2) or the checksum method (M9). Set them as you want first, then lock.</span>
        </span>
      </label>
      <form onSubmit={(e) => void changePin(e)} className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">New PIN</span>
          <input type="password" inputMode="numeric" autoComplete="off" value={newPin} onChange={(e) => setNewPin(e.target.value)} className="w-36 rounded-md border border-line bg-bg px-3 py-1 font-code" />
        </label>
        <button type="submit" className="rounded-md border border-line px-3 py-1.5 text-sm">
          Change PIN
        </button>
        {message && (
          <span role="status" className="text-sm">
            {message}
          </span>
        )}
      </form>
      <button type="button" onClick={onLock} className="rounded-md border border-line px-3 py-1.5 text-sm font-medium">
        🔒 Lock the teacher area
      </button>
    </section>
  );
}

/** Teacher area: results and CSV export, content packs, and settings, behind a PIN. */
export default function TeacherScreen() {
  const profiles = useApp((s) => s.profiles);
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  useEffect(() => {
    let cancelled = false;
    teacherSettings()
      .then((s) => !cancelled && setHasPin(!!s.pinHash))
      .catch(() => !cancelled && setHasPin(false));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Teacher</h1>
      {hasPin === null ? null : !unlocked ? (
        <PinForm hasPin={hasPin} onUnlock={() => setUnlocked(true)} />
      ) : (
        <>
          <Results profiles={profiles} />
          <ContentPacks />
          <Settings
            onLock={() => {
              setUnlocked(false);
              setHasPin(true);
            }}
          />
        </>
      )}
    </div>
  );
}
