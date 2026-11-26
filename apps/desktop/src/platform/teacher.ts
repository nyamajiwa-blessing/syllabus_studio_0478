import { useEffect, useState } from 'react';
import { openStore } from './kv';

/**
 * Teacher settings, in teacher.json in the app data folder. The PIN is stored
 * as a salted SHA-256 hash. It keeps learners out of the teacher screen on a
 * shared PC; it is not strong security. Forgotten PIN: delete teacher.json.
 */

const FILE = 'teacher.json';

export interface TeacherSettings {
  pinHash?: string;
  salt?: string;
  /** Learners can't change marking options or the checksum method. */
  lockSettings?: boolean;
}

export async function teacherSettings(): Promise<TeacherSettings> {
  const store = await openStore(FILE);
  return (await store.get<TeacherSettings>('settings')) ?? {};
}

async function saveSettings(s: TeacherSettings): Promise<void> {
  await (await openStore(FILE)).set('settings', s);
  listeners.forEach((l) => l(s));
}

async function hash(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const PIN_RULE = /^\d{4,8}$/;

export async function setPin(pin: string): Promise<void> {
  if (!PIN_RULE.test(pin)) throw new Error('The PIN must be 4 to 8 digits.');
  const salt = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await saveSettings({ ...(await teacherSettings()), salt, pinHash: await hash(pin, salt) });
}

export async function checkPin(pin: string): Promise<boolean> {
  const s = await teacherSettings();
  return !!s.pinHash && !!s.salt && (await hash(pin, s.salt)) === s.pinHash;
}

export async function setLockSettings(lock: boolean): Promise<void> {
  await saveSettings({ ...(await teacherSettings()), lockSettings: lock });
}

const listeners = new Set<(s: TeacherSettings) => void>();

/** Whether a teacher has locked learner settings (live: updates when the teacher changes it). */
export function useSettingsLocked(): boolean {
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const listener = (s: TeacherSettings) => setLocked(!!s.lockSettings);
    listeners.add(listener);
    teacherSettings()
      .then((s) => !cancelled && setLocked(!!s.lockSettings))
      .catch(() => undefined);
    return () => {
      cancelled = true;
      listeners.delete(listener);
    };
  }, []);
  return locked;
}
