import { WORD_PAGE_SIZE } from '../constants/telegram-keys.ts'
import type { LessonModel, WordModel, WordProgressState } from '../models/vocabulary.ts'
import type { StateRepository } from '../repositories/state.repository.ts'
import type { VocabularyRepository } from '../repositories/vocabulary.repository.ts'
import { getSelectedLesson } from './lesson.service.ts'

export type NextWordResult =
  | { kind: 'word'; word: WordModel }
  /** Every word of the lesson has been shown; `total` is how many. */
  | { kind: 'done'; lesson: LessonModel; total: number }
  | { kind: 'no-lesson' }

const progressKey = (chatId: string, lessonId: string) => `word-progress:${chatId}:${lessonId}`

const EMPTY: WordProgressState = { currentPage: 0, totalPages: 0, seen: [] }

/** Identifies a word within a lesson: the same English word twice counts as one. */
export const wordKey = (word: WordModel) => word.enWord.trim().toLowerCase()

const loadProgress = async (state: StateRepository, chatId: string, lessonId: string) =>
  (await state.get<WordProgressState>(progressKey(chatId, lessonId))) ?? EMPTY

/**
 * The next word of the selected lesson that this chat has not been shown yet, resuming where it stopped in that
 * lesson. Words already shown (a repeated row, or a double press) are skipped. After the last word it answers `done`
 * instead of starting over; `resetLessonProgress` starts the lesson again.
 */
export async function nextWord(vocab: VocabularyRepository, state: StateRepository, chatId: string): Promise<NextWordResult> {
  const lesson = await getSelectedLesson(state, chatId)
  if (!lesson?.id) return { kind: 'no-lesson' }

  const progress = await loadProgress(state, chatId, lesson.id)
  const seen = new Set(progress.seen)
  let { totalPages } = progress
  let page = progress.currentPage + 1

  for (;;) {
    if (totalPages > 0 && page > totalPages) break
    const word = (await vocab.getWordsPaging(lesson.id, page, WORD_PAGE_SIZE))[0]
    if (!word) break
    totalPages = word.totalPages || totalPages || 1
    if (seen.has(wordKey(word))) {
      page += 1
      continue
    }
    seen.add(wordKey(word))
    await state.set<WordProgressState>(progressKey(chatId, lesson.id), { currentPage: page, totalPages, seen: [...seen] })
    return { kind: 'word', word }
  }

  const currentPage = Math.max(progress.currentPage, totalPages)
  await state.set<WordProgressState>(progressKey(chatId, lesson.id), { currentPage, totalPages, seen: [...seen] })
  return { kind: 'done', lesson, total: seen.size }
}

/** Forgets the words shown in the selected lesson, so it starts from its first word. Other lessons are kept. */
export async function resetLessonProgress(state: StateRepository, chatId: string): Promise<boolean> {
  const lesson = await getSelectedLesson(state, chatId)
  if (!lesson?.id) return false
  await state.set<WordProgressState>(progressKey(chatId, lesson.id), EMPTY)
  return true
}
