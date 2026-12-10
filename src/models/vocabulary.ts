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

export interface PageData<T> {
  currentPage: number
  totalPages: number
  data: T[]
}

export type LessonDataModel = PageData<LessonModel>
export type WordDataModel = PageData<WordModel>

/** Where a chat is in the lesson list. */
export interface LessonPagingState {
  currentPage: number
  totalPages: number
}

/** Where a chat is in the words of its selected lesson (one word per page). */
export interface WordPagingState {
  lesson: string
  currentPage: number
  totalPages: number
}

export interface InlineKeyboardButton {
  text: string
  callback_data: string
}
