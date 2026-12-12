import type { ExampleInput, ExampleWriterInfo, LessonModel, WordExample, WordModel } from '../../models/vocabulary.ts'
import { ExampleRepository } from '../../repositories/example.repository.ts'
import { ChatRepository, type ChatMessageOptions } from '../../repositories/chat.repository.ts'
import { StateRepository } from '../../repositories/state.repository.ts'
import { VocabularyRepository } from '../../repositories/vocabulary.repository.ts'

export type SentMessage = { kind: 'text' | 'photo'; chatId: string; text: string; photoUrl?: string; options: ChatMessageOptions }

/** In-memory chat for tests: records what was sent and acknowledged. */
export class InMemoryChatRepository extends ChatRepository {
  readonly sent: SentMessage[] = []
  readonly acked: string[] = []

  async sendText(chatId: string, text: string, options: ChatMessageOptions = {}): Promise<void> {
    this.sent.push({ kind: 'text', chatId, text, options })
  }

  async sendPhoto(chatId: string, photoUrl: string, text: string, options: ChatMessageOptions = {}): Promise<void> {
    this.sent.push({ kind: 'photo', chatId, text, photoUrl, options })
  }

  async ackCallback(callbackQueryId: string): Promise<void> {
    this.acked.push(callbackQueryId)
  }
}

/** In-memory state for tests (values are round-tripped through JSON, like the real store). */
export class InMemoryStateRepository extends StateRepository {
  readonly values = new Map<string, string>()

  async get<T>(key: string): Promise<T | null> {
    const raw = this.values.get(key)
    return raw === undefined ? null : (JSON.parse(raw) as T)
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.values.set(key, JSON.stringify(value))
  }
}

/**
 * In-memory vocabulary for tests: lessons and words are paged like the real store (each item carries `totalPages`);
 * a word has a picture unless its id is in `missingPictures`.
 */
export class InMemoryVocabularyRepository extends VocabularyRepository {
  readonly missingPictures = new Set<string>()

  constructor(
    private readonly lessons: LessonModel[] = [],
    private readonly words: Record<string, WordModel[]> = {}
  ) {
    super()
  }

  async getLessonsPaging(pageNumber: number, pageSize: number): Promise<LessonModel[]> {
    const totalPages = Math.max(1, Math.ceil(this.lessons.length / pageSize))
    return this.lessons.slice((pageNumber - 1) * pageSize, pageNumber * pageSize).map((l) => ({ ...l, totalPages }))
  }

  async getLessonById(lessonId: string): Promise<LessonModel | null> {
    return this.lessons.find((l) => l.id === lessonId) ?? null
  }

  async getWordsPaging(lesson: string, pageNumber: number, pageSize: number): Promise<WordModel[]> {
    const all = this.words[lesson] ?? []
    const totalPages = Math.max(1, Math.ceil(all.length / pageSize))
    return all.slice((pageNumber - 1) * pageSize, pageNumber * pageSize).map((w) => ({ ...w, totalPages }))
  }

  async getWordImageUrl(word: WordModel): Promise<string | null> {
    return this.missingPictures.has(word.enWord) ? null : `https://img.test/${word.category}__${word.picture}`
  }
}

/**
 * In-memory example writer for tests: returns `example` (null by default), or throws `failWith` when set. The
 * connection check answers `connection` (null = turned off), or throws `checkFailWith` when set.
 */
export class InMemoryExampleRepository extends ExampleRepository {
  example: WordExample | null = null
  failWith: Error | null = null
  readonly asked: string[] = []
  /** Every input as given, for checking what reached the writer. */
  readonly inputs: ExampleInput[] = []
  connection: ExampleWriterInfo | null = {
    model: 'fake-model',
    displayName: 'Fake model',
    candidates: ['fake-model', 'fake-model-old'],
    discoveredAt: '2026-12-11T00:00:00.000Z'
  }
  checkFailWith: Error | null = null

  async checkConnection(): Promise<ExampleWriterInfo | null> {
    if (this.checkFailWith) throw this.checkFailWith
    return this.connection
  }

  async generate(word: ExampleInput): Promise<WordExample | null> {
    this.asked.push(word.enWord)
    this.inputs.push({ enWord: word.enWord, meaning: word.meaning, enPosition: word.enPosition, categoryTitle: word.categoryTitle })
    if (this.failWith) throw this.failWith
    return this.example
  }
}
