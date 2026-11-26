import { openStore } from '../../platform/kv';

interface Draft {
  source: string;
  files: Record<string, string[]>;
  requireDeclarations: boolean;
}

/**
 * Put a program into the learner's Pseudocode Interpreter (M1), replacing what is
 * there, so another module can say "open this in the interpreter". Keeps their files.
 */
export async function sendToInterpreter(profileId: string | null, source: string): Promise<void> {
  const store = await openStore('pseudocode.json');
  const key = `draft:${profileId ?? 'guest'}`;
  const existing = await store.get<Draft>(key);
  await store.set(key, { source, files: existing?.files ?? {}, requireDeclarations: existing?.requireDeclarations ?? true });
}
