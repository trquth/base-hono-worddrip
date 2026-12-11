import { generateExample, getModel, type GeminiCredentials } from '../lib/gemini.ts'
import type { ExampleInput, ExampleWriterInfo, WordExample } from '../models/vocabulary.ts'
import { ExampleRepository } from './example.repository.ts'

/** A key that is empty or `disabled` turns Gemini off: nothing is sent. */
const isSet = (value: string | undefined) => !!value && value.trim() !== '' && value.trim().toLowerCase() !== 'disabled'

export class GeminiExampleRepository extends ExampleRepository {
  constructor(private readonly creds: GeminiCredentials) {
    super()
  }

  async generate(word: ExampleInput): Promise<WordExample | null> {
    if (!isSet(this.creds.apiKey)) return null
    return generateExample(this.creds, word)
  }

  async checkConnection(): Promise<ExampleWriterInfo | null> {
    if (!isSet(this.creds.apiKey)) return null
    return getModel(this.creds)
  }
}
