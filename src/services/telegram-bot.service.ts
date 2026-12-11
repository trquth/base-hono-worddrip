import { LESSON_PREFIX, TelegramKeys } from '../constants/telegram-keys.ts'
import type { TelegramUpdate } from '../schemas/telegram-update.schema.ts'
import type { ChatRepository } from '../repositories/chat.repository.ts'
import type { ExampleRepository } from '../repositories/example.repository.ts'
import type { StateRepository } from '../repositories/state.repository.ts'
import type { VocabularyRepository } from '../repositories/vocabulary.repository.ts'
import {
  getFirstLessonsPage,
  getNextLessonsPage,
  getPreviousLessonsPage,
  selectLesson
} from './lesson.service.ts'
import {
  chooseLessonFirstText,
  lessonDoneKeyboard,
  lessonDoneText,
  lessonListKeyboard,
  lessonListText,
  noLessonsText,
  reloadButton,
  selectedLessonText,
  startLearningKeyboard,
  wordMeaningKeyboard,
  wordMeaningText
} from './telegram-template.service.ts'
import { type NextWordResult, nextWord, nextWordInCourse, resetLessonProgress, wordCard } from './word.service.ts'

export type BotDeps = {
  chat: ChatRepository
  vocab: VocabularyRepository
  state: StateRepository
  examples: ExampleRepository
}

async function sendLessons(deps: BotDeps, chatId: string, page: 'first' | 'next' | 'previous') {
  const fetchPage = { first: getFirstLessonsPage, next: getNextLessonsPage, previous: getPreviousLessonsPage }[page]
  const data = await fetchPage(deps.vocab, deps.state, chatId)
  if (data.data.length === 0) {
    await deps.chat.sendText(chatId, noLessonsText, { keyboard: [[reloadButton()]] })
    return
  }
  await deps.chat.sendText(chatId, lessonListText, { keyboard: lessonListKeyboard(data) })
}

async function sendSelectedLesson(deps: BotDeps, chatId: string, lessonId: string) {
  const lesson = await selectLesson(deps.vocab, deps.state, chatId, lessonId)
  if (!lesson) return
  await deps.chat.sendText(chatId, selectedLessonText(lesson), { keyboard: startLearningKeyboard() })
}

/** What one Next Word sent: a word card, the lesson-done message, or the pick-a-lesson message. */
export type SentWord = { status: 'sent'; word: string } | { status: 'done'; total: number } | { status: 'no-lesson' }

/** The Next Word button: the selected lesson's next word, or the lesson-done message at its end. */
async function sendWord(deps: BotDeps, chatId: string): Promise<SentWord> {
  return sendResult(deps, chatId, await nextWord(deps.vocab, deps.state, chatId))
}

async function sendResult(deps: BotDeps, chatId: string, result: NextWordResult): Promise<SentWord> {
  if (result.kind === 'no-lesson') {
    await deps.chat.sendText(chatId, chooseLessonFirstText)
    return { status: 'no-lesson' }
  }
  if (result.kind === 'done') {
    await deps.chat.sendText(chatId, lessonDoneText(result.lesson, result.total), { keyboard: lessonDoneKeyboard() })
    return { status: 'done', total: result.total }
  }
  const { word } = result
  // The AI example is extra: fetched alongside the picture, and the card goes out without it if it fails.
  const { pictureUrl: photo, example } = await wordCard(deps.vocab, deps.examples, word)
  const text = wordMeaningText(word, example)
  const options = { keyboard: wordMeaningKeyboard() }
  // A word without a reachable picture is still worth showing.
  if (photo) await deps.chat.sendPhoto(chatId, photo, text, options)
  else await deps.chat.sendText(chatId, text, options)
  return { status: 'sent', word: word.enWord }
}

/**
 * Sends the next word of the course to the chat as the Next Word button sends a card (for the Apps Script scheduler).
 * Unlike the button it never stops at the end of a lesson: it moves on to the next lesson, and after the last one it
 * starts the course again (`nextWordInCourse`). Unlike the webhook, failures are thrown, so the caller sees them.
 */
export async function sendNextWord(deps: BotDeps, chatId: string): Promise<SentWord> {
  return sendResult(deps, chatId, await nextWordInCourse(deps.vocab, deps.state, chatId))
}

async function handleCallback(deps: BotDeps, chatId: string, command: string) {
  switch (command) {
    case TelegramKeys.LESSON_NEXT_PAGE:
      return sendLessons(deps, chatId, 'next')
    case TelegramKeys.LESSON_PREVIOUS_PAGE:
      return sendLessons(deps, chatId, 'previous')
    case TelegramKeys.BACK_TO_LESSONS:
    case TelegramKeys.LESSONS_RELOAD_ACTION:
      return sendLessons(deps, chatId, 'first')
    case TelegramKeys.START_LEARNING:
    case TelegramKeys.NEXT_WORD:
      return sendWord(deps, chatId)
    case TelegramKeys.REVIEW_LESSON:
      await resetLessonProgress(deps.state, chatId)
      return sendWord(deps, chatId)
    default:
      if (command.startsWith(LESSON_PREFIX)) return sendSelectedLesson(deps, chatId, command.slice(LESSON_PREFIX.length))
  }
}

/** `/all_lessons` and `/all_lessons@MyBot` are the same command. */
const commandName = (text: string) => (text.startsWith('/') ? (text.slice(1).split(/[\s@]/)[0] ?? '') : '')

/**
 * Handles one Telegram update from `allowedChatId`; updates from any other chat are ignored.
 * Returns whether the update was one the bot acts on.
 */
export async function handleUpdate(deps: BotDeps, update: TelegramUpdate, allowedChatId: string): Promise<boolean> {
  const query = update.callback_query
  if (query) {
    const chatId = query.message?.chat.id
    if (chatId === undefined || String(chatId) !== allowedChatId) return false
    await deps.chat.ackCallback(query.id)
    await handleCallback(deps, String(chatId), query.data ?? '')
    return true
  }

  const message = update.message
  if (message && String(message.chat.id) === allowedChatId) {
    if (commandName(message.text ?? '') === TelegramKeys.ALL_LESSONS) {
      await sendLessons(deps, String(message.chat.id), 'first')
      return true
    }
  }
  return false
}
