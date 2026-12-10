import { WORD_PAGE_SIZE } from '../constants/telegram-keys.ts'
import type { WordDataModel, WordModel, WordPagingState } from '../models/vocabulary.ts'
import type { StateRepository } from '../repositories/state.repository.ts'
import type { VocabularyRepository } from '../repositories/vocabulary.repository.ts'
import { getSelectedLessonId } from './lesson.service.ts'

const pagingKey = (chatId: string) => `word-paging:${chatId}`

const INITIAL: WordPagingState = { lesson: '', currentPage: 1, totalPages: 0 }

const loadPaging = async (state: StateRepository, chatId: string) =>
  (await state.get<WordPagingState>(pagingKey(chatId))) ?? INITIAL

async function getWords(
  vocab: VocabularyRepository,
  state: StateRepository,
  chatId: string,
  lesson: string,
  page: number
): Promise<WordDataModel> {
  const rows = await vocab.getWordsPaging(lesson, page, WORD_PAGE_SIZE)
  if (rows.length === 0) {
    const { totalPages } = await loadPaging(state, chatId)
    const currentPage = page > totalPages ? totalPages + 1 : page
    if (page > totalPages) await state.set<WordPagingState>(pagingKey(chatId), { lesson, currentPage, totalPages })
    return { currentPage, totalPages, data: [] }
  }
  const totalPages = rows[0]?.totalPages || 1
  const currentPage = page > totalPages + 1 ? totalPages : page
  await state.set<WordPagingState>(pagingKey(chatId), { lesson, currentPage, totalPages })
  return { currentPage, totalPages, data: rows }
}

/**
 * The next word of the selected lesson: the first one when the lesson just changed, the one after the current
 * otherwise, and back to the first once the end is passed. Null when the chat has not selected a lesson.
 */
export async function nextWord(
  vocab: VocabularyRepository,
  state: StateRepository,
  chatId: string
): Promise<WordModel | null> {
  const lesson = await getSelectedLessonId(state, chatId)
  if (!lesson) return null
  const paging = await loadPaging(state, chatId)
  const page = paging.lesson === lesson ? paging.currentPage + 1 : 1
  let result = await getWords(vocab, state, chatId, lesson, page)
  if (result.data.length === 0) result = await getWords(vocab, state, chatId, lesson, 1)
  return result.data[0] ?? null
}
