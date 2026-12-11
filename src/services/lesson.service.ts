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

export async function getSelectedLessonId(state: StateRepository, chatId: string): Promise<string> {
  return (await getSelectedLesson(state, chatId))?.id ?? ''
}
