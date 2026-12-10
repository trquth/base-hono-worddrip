import type { LessonModel, WordModel } from '../models/vocabulary.ts'

/** The port to the vocabulary store: lessons and the words of a lesson. */
export abstract class VocabularyRepository {
  /** One page of lessons; each item carries `totalPages`. Empty when the page is past the end. */
  abstract getLessonsPaging(pageNumber: number, pageSize: number): Promise<LessonModel[]>
  abstract getLessonById(lessonId: string): Promise<LessonModel | null>
  /** One page of the words of a lesson; each item carries `totalPages`. Empty when past the end. */
  abstract getWordsPaging(lesson: string, pageNumber: number, pageSize: number): Promise<WordModel[]>
  /** Public picture URL of a word, or null when it has none or the file is missing. */
  abstract getWordImageUrl(word: WordModel): Promise<string | null>
}
