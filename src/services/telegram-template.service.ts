import { TelegramKeys } from '../constants/telegram-keys.ts'
import { escapeMarkdownV2 } from '../lib/telegram.ts'
import type { InlineKeyboardButton, LessonDataModel, LessonModel, WordExample, WordModel } from '../models/vocabulary.ts'

const button = (text: string, data: string): InlineKeyboardButton => ({ text, callback_data: data })

export const reloadButton = (): InlineKeyboardButton => button('🔄 Reload', TelegramKeys.LESSONS_RELOAD_ACTION)

/** Two lesson buttons per row, then a Previous / page / Next row (or a Reload button past the last page). */
export function lessonListKeyboard(data: LessonDataModel): InlineKeyboardButton[][] {
  const buttons = data.data.map((lesson) =>
    button(`${lesson.sort}. ${lesson.title.toUpperCase()} (${lesson.viTitle})`, `lesson_${lesson.id}`)
  )
  const rows: InlineKeyboardButton[][] = []
  for (let i = 0; i < buttons.length; i += 2) rows.push(buttons.slice(i, i + 2))

  const { currentPage, totalPages } = data
  if (currentPage > totalPages) {
    rows.push([reloadButton()])
    return rows
  }
  const canPrevious = currentPage > 1
  const canNext = currentPage < totalPages
  rows.push([
    button(canPrevious ? '◀️ Previous' : '⛔ Previous', canPrevious ? TelegramKeys.LESSON_PREVIOUS_PAGE : TelegramKeys.NO_ACTION),
    button(`${currentPage} / ${totalPages}`, TelegramKeys.NO_ACTION),
    button(canNext ? 'Next ▶️' : '⛔ Next', canNext ? TelegramKeys.LESSON_NEXT_PAGE : TelegramKeys.NO_ACTION)
  ])
  return rows
}

export const lessonListText = '📚 Pick a lesson to begin:'
export const noLessonsText = escapeMarkdownV2('🌱 No lessons yet. Tap Reload to try again.')
export const chooseLessonFirstText = escapeMarkdownV2('👉 Pick a lesson first: /all_lessons')

export function selectedLessonText(lesson: LessonModel): string {
  return (
    `🎯 Lesson picked: *${escapeMarkdownV2(lesson.title)}* \\- \\(_${escapeMarkdownV2(lesson.viTitle)}_\\)\n` +
    `This lesson has *${lesson.totalWord}* words\\.\n` +
    `${'\\-'.repeat(90)}\n` +
    '🚀 Tap Start Learning when you\'re ready\\.\n' +
    '✨ Have fun\\!'
  )
}

export const startLearningKeyboard = (): InlineKeyboardButton[][] => [
  [button('⬅️ Back to Lessons', TelegramKeys.BACK_TO_LESSONS), button('🚀 Start Learning', TelegramKeys.START_LEARNING)]
]

export function lessonDoneText(lesson: LessonModel, total: number): string {
  return (
    `🏆 Great job\\! You finished all *${total}* words of *${escapeMarkdownV2(lesson.title)}*\\!\n` +
    'Tap Review again to practise them once more\\.'
  )
}

export const lessonDoneKeyboard = (): InlineKeyboardButton[][] => [
  [button('⬅️ Back to Lessons', TelegramKeys.BACK_TO_LESSONS), button('🔁 Review again', TelegramKeys.REVIEW_LESSON)]
]

export const wordMeaningKeyboard = (): InlineKeyboardButton[][] => [
  [button('❤️ Remember', TelegramKeys.REMEMBER_WORD), button('Next Word ▶️', TelegramKeys.NEXT_WORD)]
]

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The example sentence in MarkdownV2 with the studied word in bold capitals. A phrase matches exactly; a single
 * word also matches its plural, -ing, -ed (with a doubled last letter) and -ion forms.
 */
export function highlightWordInSentence(sentence: string, word: string): string {
  try {
    const escaped = escapeRegExp(word)
    const regex = word.includes(' ')
      ? new RegExp(`\\b${escaped}\\b`, 'gi')
      : new RegExp(`\\b${escaped}(s|es|${escapeRegExp(word.slice(-1))}?(ing|ed)|ion|ions)?\\b`, 'gi')

    const parts: string[] = []
    let last = 0
    for (const match of sentence.matchAll(regex)) {
      if (match.index > last) parts.push(escapeMarkdownV2(sentence.slice(last, match.index)))
      parts.push(`*${escapeMarkdownV2(match[0].toUpperCase())}*`)
      last = match.index + match[0].length
    }
    if (last < sentence.length) parts.push(escapeMarkdownV2(sentence.slice(last)))
    return parts.join('')
  } catch {
    return escapeMarkdownV2(sentence)
  }
}

/** The word card; the AI sentence (word highlighted) and its Vietnamese translation replace the dictionary example, which is shown only when there is no AI example. */
export function wordMeaningText(word: WordModel, example?: WordExample | null): string {
  const head =
    `*${escapeMarkdownV2(word.enWord.toUpperCase())}* \\- _${escapeMarkdownV2(word.phonetic)}_\n` +
    `🔎 \\(${escapeMarkdownV2(word.enPosition)}\\) ${escapeMarkdownV2(word.meaning)}\n`
  if (!example) return head + `📝 Ex\\. ${highlightWordInSentence(word.sentenceEn, word.enWord)}\n`
  return head + `✨ AI Ex\\. ${highlightWordInSentence(example.en, word.enWord)}\n` + `🇻🇳 ${escapeMarkdownV2(example.vi)}\n`
}
