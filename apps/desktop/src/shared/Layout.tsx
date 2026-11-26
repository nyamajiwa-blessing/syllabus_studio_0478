import type { ReactNode } from 'react';
import { useActiveProfile, useApp, type Theme } from './app-store';

const THEMES: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'projector', label: 'Projector' },
];

export function Layout({ children }: { children: ReactNode }) {
  const { theme, setTheme, navigate, route } = useApp();
  const profile = useActiveProfile();

  const navButton = (label: string, target: 'home' | 'progress' | 'profiles' | 'teacher') => (
    <button
      type="button"
      onClick={() => navigate({ screen: target })}
      aria-current={route.screen === target ? 'page' : undefined}
      className="rounded-md px-3 py-1.5 text-sm font-medium text-muted hover:bg-surface-2 hover:text-fg aria-[current=page]:bg-surface-2 aria-[current=page]:text-fg"
    >
      {label}
    </button>
  );

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-5 py-2.5">
        <button
          type="button"
          onClick={() => profile && navigate({ screen: 'home' })}
          className="mr-2 text-lg font-bold tracking-tight"
        >
          SyllabusStudio<span className="text-accent">-0478</span>
        </button>

        {profile && (
          <nav aria-label="Main" className="flex gap-1">
            {navButton('Home', 'home')}
            {navButton('Progress', 'progress')}
            {navButton('Learners', 'profiles')}
          </nav>
        )}

        <div className="ml-auto flex items-center gap-3">
          {navButton('Teacher', 'teacher')}
          {profile && (
            <span className="text-sm text-muted">
              <span className="font-semibold text-fg">{profile.name}</span>
              {profile.className && <> · {profile.className}</>}
            </span>
          )}
          <label className="flex items-center gap-2 text-sm text-muted">
            Theme
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as Theme)}
              className="rounded-md border border-line bg-surface px-2 py-1 text-fg"
            >
              {THEMES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-6">{children}</main>
    </div>
  );
}
