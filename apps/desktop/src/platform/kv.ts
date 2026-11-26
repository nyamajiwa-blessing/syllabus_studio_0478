import { isTauri } from '@tauri-apps/api/core';

/**
 * Small persistent key-value store for settings and profiles.
 *
 * In the desktop app this is tauri-plugin-store (a JSON file in the per-OS-user
 * app data directory). In a plain browser (`pnpm dev:web`, tests) it falls back
 * to localStorage, so the UI can be developed without the Rust side.
 */
export interface KeyValueStore {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
}

const cache = new Map<string, Promise<KeyValueStore>>();

export function openStore(file: string): Promise<KeyValueStore> {
  let store = cache.get(file);
  if (!store) {
    store = isTauri() ? openTauriStore(file) : Promise.resolve(openBrowserStore(file));
    cache.set(file, store);
  }
  return store;
}

async function openTauriStore(file: string): Promise<KeyValueStore> {
  const { load } = await import('@tauri-apps/plugin-store');
  // Write every change to disk straight away (writes are rare: settings, profiles,
  // drafts), so nothing is lost if the PC is switched off or the app is killed
  // within a debounce window.
  const store = await load(file, { autoSave: false });
  return {
    get: <T,>(key: string) => store.get<T>(key),
    set: async (key, value) => {
      await store.set(key, value);
      await store.save();
    },
  };
}

function openBrowserStore(file: string): KeyValueStore {
  const prefix = `ss:${file}:`;
  return {
    async get<T>(key: string) {
      try {
        const raw = localStorage.getItem(prefix + key);
        return raw === null ? undefined : (JSON.parse(raw) as T);
      } catch {
        return undefined;
      }
    },
    async set(key, value) {
      try {
        localStorage.setItem(prefix + key, JSON.stringify(value));
      } catch {
        // Storage unavailable (private window etc.): keep working without persistence.
      }
    },
  };
}
