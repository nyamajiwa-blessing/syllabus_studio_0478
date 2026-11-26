import { useEffect, useState } from 'react';
import { masteryByRef, progressStore, type Mastery } from '../platform/progress';
import { useActiveProfile } from '../shared/app-store';

export function ProgressScreen() {
  const profile = useActiveProfile();
  const [mastery, setMastery] = useState<Mastery[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    progressStore()
      .then((store) => store.attempts(profile.id))
      .then((attempts) => !cancelled && setMastery(masteryByRef(attempts)))
      .catch((e: unknown) => {
        console.error(e);
        if (!cancelled) setError('Progress could not be loaded.');
      });
    return () => {
      cancelled = true;
    };
  }, [profile]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Progress{profile && <span className="font-normal text-muted"> · {profile.name}</span>}</h1>

      {error && <p className="text-bad">{error}</p>}
      {mastery?.length === 0 && <p className="text-muted">No attempts yet. Practise questions appear here by syllabus reference.</p>}

      {mastery && mastery.length > 0 && (
        <table className="w-full border-collapse overflow-hidden rounded-lg bg-surface text-left">
          <thead className="bg-surface-2 text-sm text-muted">
            <tr>
              <th scope="col" className="px-4 py-2">Syllabus ref</th>
              <th scope="col" className="px-4 py-2">Attempts</th>
              <th scope="col" className="px-4 py-2">Marks</th>
              <th scope="col" className="w-1/2 px-4 py-2">Mastery</th>
            </tr>
          </thead>
          <tbody>
            {mastery.map((m) => (
              <tr key={m.syllabusRef} className="border-t border-line">
                <td className="px-4 py-2 font-code font-bold">{m.syllabusRef}</td>
                <td className="px-4 py-2">{m.attempts}</td>
                <td className="px-4 py-2">
                  {m.score} / {m.maxScore}
                </td>
                <td className="px-4 py-2">
                  <div className="flex items-center gap-3">
                    <div
                      className="h-3 flex-1 overflow-hidden rounded-full bg-surface-2"
                      role="progressbar"
                      aria-valuenow={m.percent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${m.syllabusRef} mastery`}
                    >
                      <div className="h-full rounded-full bg-accent" style={{ width: `${m.percent}%` }} />
                    </div>
                    <span className="w-12 text-right font-semibold">{m.percent}%</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
