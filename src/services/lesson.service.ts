import { LESSON_PAGE_SIZE } from '../constants/telegram-keys.ts'
import type { LessonDataModel, LessonModel, LessonPagingState } from '../models/vocabulary.ts'
import type { StateRepository } from '../repositories/state.repository.ts'
import type { VocabularyRepository } from '../repositories/vocabulary.repository.ts'

const pagingKey = (chatId: string) => `lesson-paging:${chatId}`
const selectedKey = (chatId: string) => `selected-lesson:${chatId}`

const INITIAL: LessonPagingState = { currentPage: 1, totalPages: 0 }

async function loadPaging(state: StateRepository, chatId: string): Promise<LessonPagingState> {
  return (await state.get<LessonPagingState>(pagingKey(chatId))) ?? INITIAL
}

/**
 * Fetches a lesson page and remembers where the chat is. A page past the end gives `data: []` and
 * `currentPage: totalPages + 1`, which the message turns into a "reload" button.
 */
async function getLessons(
  vocab: VocabularyRepository,
  state: StateRepository,
  chatId: string,
  page: number
): Promise<LessonDataModel> {
  const rows = await vocab.getLessonsPaging(page, LESSON_PAGE_SIZE)
  if (rows.length === 0) {
    const { totalPages } = await loadPaging(state, chatId)
    const currentPage = page > totalPages ? totalPages + 1 : page
    if (page > totalPages) await state.set<LessonPagingState>(pagingKey(chatId), { currentPage, totalPages })
    return { currentPage, totalPages, data: [] }
  }
  const totalPages = rows[0]?.totalPages || 1
  const currentPage = page > totalPages + 1 ? totalPages : page
  await state.set<LessonPagingState>(pagingKey(chatId), { currentPage, totalPages })
  return { currentPage, totalPages, data: rows }
}

export async function getFirstLessonsPage(vocab: VocabularyRepository, state: StateRepository, chatId: string) {
  return getLessons(vocab, state, chatId, 1)
}

export async function getNextLessonsPage(vocab: VocabularyRepository, state: StateRepository, chatId: string) {
  const { currentPage } = await loadPaging(state, chatId)
  return getLessons(vocab, state, chatId, currentPage + 1)
}

export async function getPreviousLessonsPage(vocab: VocabularyRepository, state: StateRepository, chatId: string) {
  const { currentPage } = await loadPaging(state, chatId)
  return getLessons(vocab, state, chatId, Math.max(1, currentPage - 1))
}

/** Looks a lesson up and, if it exists, makes it the chat's selected lesson. */
export async function selectLesson(
  vocab: VocabularyRepository,
  state: StateRepository,
  chatId: string,
  lessonId: string
): Promise<LessonModel | null> {
  if (!lessonId.trim()) return null
  const lesson = await vocab.getLessonById(lessonId)
  if (!lesson) return null
  await state.set<LessonModel>(selectedKey(chatId), lesson)
  return lesson
}

export async function getSelectedLesson(state: StateRepository, chatId: string): Promise<LessonModel | null> {
  return state.get<LessonModel>(selectedKey(chatId))
}

/**
 * The chat's selected lesson; with none selected, the first lesson of the store is selected and returned (the words
 * API and the scheduler need no button press first). `null` only when the store has no lessons.
 */
export async function ensureSelectedLesson(
  vocab: VocabularyRepository,
  state: StateRepository,
  chatId: string
): Promise<LessonModel | null> {
  const selected = await getSelectedLesson(state, chatId)
  if (selected?.id) return selected
  const first = (await vocab.getLessonsPaging(1, 1))[0]
  if (!first?.id) return null
  return selectLesson(vocab, state, chatId, first.id)
}

export async function getSelectedLessonId(state: StateRepository, chatId: string): Promise<string> {
  return (await getSelectedLesson(state, chatId))?.id ?? ''
}

/** Lessons asked for per Supabase call when listing them all, and a stop in case `totalPages` is ever wrong. */
const ALL_LESSONS_PAGE_SIZE = 100
const ALL_LESSONS_MAX_PAGES = 20

export type LessonSummary = Pick<LessonModel, 'id' | 'title' | 'viTitle' | 'sort' | 'totalWord'>

/**
 * Every lesson, in the store's order, read page by page. Read-only: unlike the lesson list in the bot, it saves no
 * chat's position.
 */
export async function getAllLessons(vocab: VocabularyRepository): Promise<{ total: number; lessons: LessonSummary[] }> {
  const lessons: LessonSummary[] = []
  for (let page = 1; page <= ALL_LESSONS_MAX_PAGES; page++) {
    const rows = await vocab.getLessonsPaging(page, ALL_LESSONS_PAGE_SIZE)
    for (const { id, title, viTitle, sort, totalWord } of rows) lessons.push({ id, title, viTitle, sort, totalWord })
    const totalPages = rows[0]?.totalPages || 1
    if (rows.length < ALL_LESSONS_PAGE_SIZE || page >= totalPages) break
  }
  return { total: lessons.length, lessons }
}
