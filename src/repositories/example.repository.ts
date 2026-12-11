import type { ExampleInput, ExampleWriterInfo, WordExample } from '../models/vocabulary.ts'

/** The port to whatever writes example sentences for a word. */
export abstract class ExampleRepository {
  /** A new example for the word, or null when the generator is turned off. Throws `AppError` on failure. */
  abstract generate(word: ExampleInput): Promise<WordExample | null>
  /** Checks the writer can be reached and its model exists, or null when it is turned off. Throws `AppError` on failure. */
  abstract checkConnection(): Promise<ExampleWriterInfo | null>
}
