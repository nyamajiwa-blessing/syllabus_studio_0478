import { useState, type FormEvent } from 'react';
import { useApp } from '../shared/app-store';

/** Local learner profiles for shared lab PCs: name and class, no passwords. */
export function ProfilesScreen() {
  const { profiles, activeProfileId, addProfile, removeProfile, selectProfile } = useApp();
  const [name, setName] = useState('');
  const [className, setClassName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const create = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const profile = addProfile(name, className);
    setName('');
    setClassName('');
    selectProfile(profile.id);
  };

  const sorted = [...profiles].sort(
    (a, b) => a.className.localeCompare(b.className) || a.name.localeCompare(b.name),
  );

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <section className="space-y-3">
        <h1 className="text-2xl font-bold">{activeProfileId ? 'Learners' : 'Who is learning?'}</h1>
        {sorted.length === 0 ? (
          <p className="text-muted">No learners on this computer yet. Add yourself below.</p>
        ) : (
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {sorted.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                <button
                  type="button"
                  onClick={() => selectProfile(p.id)}
                  className="flex-1 text-left"
                  aria-current={p.id === activeProfileId ? 'true' : undefined}
                >
                  <span className="font-semibold">{p.name}</span>
                  {p.className && <span className="text-muted"> · {p.className}</span>}
                  {p.id === activeProfileId && <span className="ml-2 text-sm text-accent">(current)</span>}
                </button>
                {confirmDelete === p.id ? (
                  <span className="flex items-center gap-2 text-sm">
                    Delete {p.name} and their progress?
                    <button
                      type="button"
                      onClick={() => {
                        void removeProfile(p.id);
                        setConfirmDelete(null);
                      }}
                      className="rounded-md bg-bad px-2 py-1 font-semibold text-surface"
                    >
                      Delete
                    </button>
                    <button type="button" onClick={() => setConfirmDelete(null)} className="rounded-md border border-line px-2 py-1">
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setConfirmDelete(p.id)} className="text-sm text-muted hover:text-bad">
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Add a learner</h2>
        <form onSubmit={create} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm text-muted">
            Name
            <input
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-md border border-line bg-surface px-3 py-2 text-base text-fg"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm text-muted">
            Class
            <input
              maxLength={30}
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="e.g. 10B"
              className="w-32 rounded-md border border-line bg-surface px-3 py-2 text-base text-fg"
            />
          </label>
          <button type="submit" className="rounded-md bg-accent px-4 py-2 font-semibold text-accent-fg">
            Add and start
          </button>
        </form>
        <p className="text-sm text-muted">Profiles and progress stay on this computer.</p>
      </section>
    </div>
  );
}
