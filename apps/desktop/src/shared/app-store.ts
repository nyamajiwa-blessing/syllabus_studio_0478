import { create } from 'zustand';
import { openStore } from '../platform/kv';
import { progressStore } from '../platform/progress';

export type Theme = 'light' | 'dark' | 'projector';

export interface Profile {
  id: string;
  name: string;
  className: string;
  createdAt: string;
}

export type Route =
  | { screen: 'home' }
  | { screen: 'module'; moduleId: string }
  | { screen: 'progress' }
  | { screen: 'profiles' }
  | { screen: 'teacher' };

interface AppState {
  ready: boolean;
  theme: Theme;
  profiles: Profile[];
  activeProfileId: string | null;
  route: Route;

  hydrate(): Promise<void>;
  navigate(route: Route): void;
  setTheme(theme: Theme): void;
  addProfile(name: string, className: string): Profile;
  removeProfile(id: string): Promise<void>;
  selectProfile(id: string | null): void;
}

const SETTINGS_FILE = 'settings.json';
const PROFILES_FILE = 'profiles.json';

function defaultTheme(): Theme {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function save(file: string, key: string, value: unknown): void {
  void openStore(file)
    .then((s) => s.set(key, value))
    .catch((e: unknown) => console.error(`Could not save ${key} to ${file}`, e));
}

export const useApp = create<AppState>()((set, get) => ({
  ready: false,
  theme: 'light',
  profiles: [],
  activeProfileId: null,
  route: { screen: 'home' },

  async hydrate() {
    const [settings, profileStore] = await Promise.all([openStore(SETTINGS_FILE), openStore(PROFILES_FILE)]);
    const [theme, profiles, activeProfileId] = await Promise.all([
      settings.get<Theme>('theme'),
      profileStore.get<Profile[]>('profiles'),
      profileStore.get<string | null>('activeProfileId'),
    ]);
    const list = profiles ?? [];
    set({
      ready: true,
      theme: theme ?? defaultTheme(),
      profiles: list,
      activeProfileId: list.some((p) => p.id === activeProfileId) ? (activeProfileId ?? null) : null,
    });
  },

  navigate(route) {
    set({ route });
  },

  setTheme(theme) {
    set({ theme });
    save(SETTINGS_FILE, 'theme', theme);
  },

  addProfile(name, className) {
    const profile: Profile = {
      id: crypto.randomUUID(),
      name: name.trim(),
      className: className.trim(),
      createdAt: new Date().toISOString(),
    };
    const profiles = [...get().profiles, profile];
    set({ profiles });
    save(PROFILES_FILE, 'profiles', profiles);
    return profile;
  },

  async removeProfile(id) {
    await (await progressStore()).deleteForProfile(id);
    const profiles = get().profiles.filter((p) => p.id !== id);
    const activeProfileId = get().activeProfileId === id ? null : get().activeProfileId;
    set({ profiles, activeProfileId });
    save(PROFILES_FILE, 'profiles', profiles);
    save(PROFILES_FILE, 'activeProfileId', activeProfileId);
  },

  selectProfile(id) {
    set({ activeProfileId: id, route: { screen: 'home' } });
    save(PROFILES_FILE, 'activeProfileId', id);
  },
}));

export function useActiveProfile(): Profile | undefined {
  return useApp((s) => s.profiles.find((p) => p.id === s.activeProfileId));
}
