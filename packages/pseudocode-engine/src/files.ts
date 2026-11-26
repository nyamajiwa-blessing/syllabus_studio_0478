/**
 * Virtual file system for OPENFILE / READFILE / WRITEFILE / CLOSEFILE.
 * Files are lists of lines that learners can see and edit in the Files panel.
 */

export type FileMode = 'READ' | 'WRITE';

export interface FileView {
  name: string;
  lines: string[];
  /** Set while the file is open. */
  mode?: FileMode;
  /** Next line READFILE will read (0-based), while open FOR READ. */
  cursor?: number;
}

export class FileError extends Error {}

export class VirtualFileSystem {
  private readonly files = new Map<string, string[]>();
  private readonly handles = new Map<string, { mode: FileMode; cursor: number }>();

  constructor(initial: Record<string, readonly string[]> = {}) {
    for (const [name, lines] of Object.entries(initial)) this.files.set(name, [...lines]);
  }

  open(name: string, mode: FileMode): void {
    if (this.handles.has(name)) {
      throw new FileError(`${name} is already open FOR ${this.handles.get(name)?.mode}. A file can be open in one mode at a time: CLOSEFILE it first.`);
    }
    if (mode === 'READ' && !this.files.has(name)) {
      throw new FileError(`There is no file called "${name}". Create it in the Files panel${this.similar(name)}.`);
    }
    // Opening FOR WRITE creates a new, empty file, replacing anything already there.
    if (mode === 'WRITE') this.files.set(name, []);
    this.handles.set(name, { mode, cursor: 0 });
  }

  readLine(name: string): string {
    const handle = this.handle(name, 'READ', 'READFILE');
    const lines = this.files.get(name) ?? [];
    if (handle.cursor >= lines.length) {
      throw new FileError(`There are no more lines to read in "${name}" (it has ${lines.length})`);
    }
    return lines[handle.cursor++] as string;
  }

  writeLine(name: string, text: string): void {
    this.handle(name, 'WRITE', 'WRITEFILE');
    this.files.get(name)?.push(text);
  }

  close(name: string): void {
    if (!this.handles.delete(name)) throw new FileError(`"${name}" isn't open, so it can't be closed`);
  }

  openNames(): string[] {
    return [...this.handles.keys()];
  }

  closeAll(): void {
    this.handles.clear();
  }

  list(): FileView[] {
    return [...this.files.entries()]
      .map(([name, lines]) => {
        const h = this.handles.get(name);
        return { name, lines: [...lines], mode: h?.mode, cursor: h?.mode === 'READ' ? h.cursor : undefined };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  toRecord(): Record<string, string[]> {
    return Object.fromEntries([...this.files.entries()].map(([n, l]) => [n, [...l]]));
  }

  private handle(name: string, mode: FileMode, statement: string): { mode: FileMode; cursor: number } {
    const handle = this.handles.get(name);
    if (!handle) throw new FileError(`Open the file first: OPENFILE "${name}" FOR ${mode}`);
    if (handle.mode !== mode) {
      throw new FileError(`"${name}" is open FOR ${handle.mode}, so ${statement} can't be used on it`);
    }
    return handle;
  }

  private similar(name: string): string {
    const match = [...this.files.keys()].find((n) => n.toLowerCase() === name.toLowerCase());
    return match ? ` (did you mean "${match}"?)` : '';
  }
}
