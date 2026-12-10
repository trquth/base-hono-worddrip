import { LESSON_PREFIX, TelegramKeys } from '../constants/telegram-keys.ts'
import type { TelegramUpdate } from '../schemas/telegram-update.schema.ts'
import type { ChatRepository } from '../repositories/chat.repository.ts'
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
  lessonListKeyboard,
  lessonListText,
  noLessonsText,
  reloadButton,
  selectedLessonText,
  startLearningKeyboard,
  wordMeaningKeyboard,
  wordMeaningText
} from './telegram-template.service.ts'
import { nextWord } from './word.service.ts'

export type BotDeps = {
  chat: ChatRepository
  vocab: VocabularyRepository
  state: StateRepository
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

async function sendWord(deps: BotDeps, chatId: string) {
  const word = await nextWord(deps.vocab, deps.state, chatId)
  if (!word) {
    await deps.chat.sendText(chatId, chooseLessonFirstText)
    return
  }
  const text = wordMeaningText(word)
  const options = { keyboard: wordMeaningKeyboard() }
  const photo = await deps.vocab.getWordImageUrl(word)
  // A word without a reachable picture is still worth showing.
  if (photo) await deps.chat.sendPhoto(chatId, photo, text, options)
  else await deps.chat.sendText(chatId, text, options)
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
