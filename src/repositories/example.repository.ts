import type { ExampleInput, WordExample } from '../models/vocabulary.ts'

/** The port to whatever writes example sentences for a word. */
export abstract class ExampleRepository {
  /** A new example for the word, or null when the generator is turned off. Throws `AppError` on failure. */
  abstract generate(word: ExampleInput): Promise<WordExample | null>
}
