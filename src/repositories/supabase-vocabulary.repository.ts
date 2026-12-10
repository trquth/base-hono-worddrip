import { keysToCamel } from '../common/case.ts'
import { rpc, urlExists, wordImageUrl, type SupabaseCredentials } from '../lib/supabase.ts'
import type { LessonModel, WordModel } from '../models/vocabulary.ts'
import { VocabularyRepository } from './vocabulary.repository.ts'

export class SupabaseVocabularyRepository extends VocabularyRepository {
  constructor(private readonly creds: SupabaseCredentials) {
    super()
  }

  async getLessonsPaging(pageNumber: number, pageSize: number): Promise<LessonModel[]> {
    const rows = await rpc<unknown[]>(this.creds, 'get_lessons_1000_basic_words_paging', {
      page_number: pageNumber,
      page_size: pageSize
    })
    return keysToCamel<LessonModel[]>(rows ?? [])
  }

  async getLessonById(lessonId: string): Promise<LessonModel | null> {
    const rows = await rpc<unknown[]>(this.creds, 'get_lesson_1000_basic_words', { lesson_id: lessonId })
    return keysToCamel<LessonModel[]>(rows ?? [])[0] ?? null
  }

  async getWordsPaging(lesson: string, pageNumber: number, pageSize: number): Promise<WordModel[]> {
    const rows = await rpc<unknown[]>(this.creds, 'get_words_paging_v2', {
      p_category: lesson,
      page_number: pageNumber,
      page_size: pageSize
    })
    return keysToCamel<WordModel[]>(rows ?? [])
  }

  async getWordImageUrl(word: WordModel): Promise<string | null> {
    if (!word.category || !word.picture) return null
    const url = wordImageUrl(this.creds, word.category, word.picture)
    return (await urlExists(url)) ? url : null
  }
}
