import { AppError, ErrorCode, err } from '../common/http/error-code.ts'
import { WORD_PAGE_SIZE } from '../constants/telegram-keys.ts'
import type { ExampleInput, LessonModel, WordExample, WordModel, WordProgressState } from '../models/vocabulary.ts'
import type { ExampleRepository } from '../repositories/example.repository.ts'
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

/** What a word card shows besides the word itself. */
export type WordCard = { pictureUrl: string | null; example: WordExample | null }

async function exampleFor(examples: ExampleRepository, word: WordModel): Promise<WordExample | null> {
  try {
    return await examples.generate(word)
  } catch (error) {
    // Only the code: the error never carries the key or URL, but nothing else is needed to diagnose it.
    console.error('word example failed:', error instanceof AppError ? error.code : 'UNKNOWN')
    return null
  }
}

/**
 * The picture and the AI example of a word, fetched in parallel. Neither is required: a missing picture or a failed
 * example is `null`.
 */
export async function wordCard(vocab: VocabularyRepository, examples: ExampleRepository, word: WordModel): Promise<WordCard> {
  const [pictureUrl, example] = await Promise.all([vocab.getWordImageUrl(word), exampleFor(examples, word)])
  return { pictureUrl, example }
}

export type LessonWord = Omit<WordModel, 'totalPages'> & { pictureUrl: string | null }

export type LessonWordsPage = {
  lesson: LessonModel
  currentPage: number
  totalPages: number
  words: LessonWord[]
}

/**
 * One page of a lesson's words with their picture URLs, or `null` when the lesson does not exist. Read-only: it never
 * touches a chat's progress. A page past the end has no words.
 */
export async function getLessonWords(
  vocab: VocabularyRepository,
  lessonId: string,
  page: number,
  pageSize: number
): Promise<LessonWordsPage | null> {
  const lesson = await vocab.getLessonById(lessonId)
  if (!lesson) return null
  const rows = await vocab.getWordsPaging(lesson.id, page, pageSize)
  const words = await Promise.all(
    rows.map(async (row) => {
      const { totalPages: _totalPages, ...word } = row
      return { ...word, pictureUrl: await vocab.getWordImageUrl(row) }
    })
  )
  const totalPages = rows[0]?.totalPages || Math.ceil((lesson.totalWord || 0) / pageSize)
  return { lesson, currentPage: page, totalPages, words }
}

export type NextWordCard =
  | { status: 'word'; lesson: LessonModel; word: Omit<WordModel, 'totalPages'>; pictureUrl: string | null; example: WordExample | null }
  | { status: 'done'; lesson: LessonModel; total: number }
  | { status: 'no-lesson' }

/**
 * The next word of the chat's selected lesson with its picture and AI example: what the Next Word button sends, as
 * data. It saves the chat's progress exactly as the button does.
 */
export async function nextWordCard(
  vocab: VocabularyRepository,
  state: StateRepository,
  examples: ExampleRepository,
  chatId: string
): Promise<NextWordCard> {
  const result = await nextWord(vocab, state, chatId)
  if (result.kind === 'no-lesson') return { status: 'no-lesson' }
  if (result.kind === 'done') return { status: 'done', lesson: result.lesson, total: result.total }
  const lesson = await getSelectedLesson(state, chatId)
  if (!lesson) return { status: 'no-lesson' }
  const { totalPages: _totalPages, ...word } = result.word
  return { status: 'word', lesson, word, ...(await wordCard(vocab, examples, result.word)) }
}

/**
 * An AI example for any word. Unlike the word card, the example is the whole point here, so a failure is not
 * swallowed: Gemini's 502 `GEMINI_ERROR` passes through, and a writer that is turned off is 503 `NOT_CONFIGURED`.
 */
export async function generateWordExample(
  examples: ExampleRepository,
  input: ExampleInput
): Promise<{ word: string; example: WordExample }> {
  const example = await examples.generate(input)
  if (!example) throw err(503, ErrorCode.NOT_CONFIGURED, 'Gemini is not configured.')
  return { word: input.enWord, example }
}
