import type { Generator } from './types';

/** Lookup of generators by id, so saved attempts and content packs can refer to them. */
export class GeneratorRegistry {
  // Generators differ in their Expected/Response types; the registry stores them type-erased.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly #byId = new Map<string, Generator<any, any>>();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  register(generator: Generator<any, any>): this {
    if (this.#byId.has(generator.id)) {
      throw new Error(`Generator "${generator.id}" is already registered`);
    }
    this.#byId.set(generator.id, generator);
    return this;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get(id: string): Generator<any, any> | undefined {
    return this.#byId.get(id);
  }

  /** Generators covering a syllabus reference (exact match or a sub-reference, e.g. "1.1" covers "1.1.6"). */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  forRef(ref: string): Generator<any, any>[] {
    return [...this.#byId.values()].filter((g) =>
      g.syllabusRefs.some((r) => r === ref || r.startsWith(`${ref}.`)),
    );
  }
}
