import { invoke, isTauri } from '@tauri-apps/api/core';

/**
 * Saving and opening text files through the system dialogs.
 *
 * In the desktop app the Rust side shows the dialog and does the reading or
 * writing, so the web page never picks a file path itself. In a plain browser
 * (`pnpm dev:web`) a download and a file picker stand in.
 */

/** Save text to a file the user chooses. Returns where it was saved, or null if cancelled. */
export async function saveTextFile(suggestedName: string, filterName: string, extension: string, contents: string): Promise<string | null> {
  if (isTauri()) return invoke<string | null>('save_text_file', { suggestedName, filterName, extension, contents });
  const url = URL.createObjectURL(new Blob([contents], { type: extension === 'csv' ? 'text/csv' : 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = suggestedName;
  a.click();
  URL.revokeObjectURL(url);
  return `Downloads/${suggestedName}`;
}

/** Let the user pick a file and return its text, or null if cancelled. */
export async function openTextFile(filterName: string, extension: string): Promise<string | null> {
  if (isTauri()) return invoke<string | null>('open_text_file', { filterName, extension });
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = `.${extension}`;
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) resolve(null);
      else void file.text().then(resolve);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}
