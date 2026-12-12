export interface LessonModel {
  id: string
  title: string
  viTitle: string
  sort: number
  totalWord: number
  totalPages?: number
}

export interface WordModel {
  enWord: string
  meaning: string
  phonetic: string
  sentenceEn: string
  sentenceVi: string
  audio: string
  picture: string
  enPosition: string
  category: string
  categoryTitle: string
  viCategoryTitle: string
  totalPages: number
}

/** What the example writer needs to know about a word. A `WordModel` is one; `categoryTitle` (its lesson) is optional. */
export type ExampleInput = Pick<WordModel, 'enWord' | 'meaning' | 'enPosition'> & { categoryTitle?: string }

/** An AI-written example sentence for a word, with its Vietnamese translation. */
/**
 * The example writer's model, as its service reports it (`GET /health/gemini`): the model the next example tries first,
 * the ranked models it would fall back to, and when that list was read (null when it could not be).
 */
export type ExampleWriterInfo = { model: string; displayName: string | null; candidates: string[]; discoveredAt: string | null }

export interface WordExample {
  en: string
  vi: string
}

export interface PageData<T> {
  currentPage: number
  totalPages: number
  data: T[]
}

export type LessonDataModel = PageData<LessonModel>

/** Where a chat is in the lesson list. */
export interface LessonPagingState {
  currentPage: number
  totalPages: number
}

/**
 * Where a chat is in one lesson (one word per page) and the words it has already been shown there
 * (`wordKey` of each), so no word is shown twice.
 */
export interface WordProgressState {
  currentPage: number
  totalPages: number
  seen: string[]
}

export interface InlineKeyboardButton {
  text: string
  callback_data: string
}
