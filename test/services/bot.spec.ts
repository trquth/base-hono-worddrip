import { describe, expect, it, vi } from 'vitest'
import { ErrorCode, err } from '../../src/common/http/error-code.ts'
import type { TelegramUpdate } from '../../src/schemas/telegram-update.schema.ts'
import { handleUpdate } from '../../src/services/telegram-bot.service.ts'
import { makeBot, word } from '../helpers.ts'

const CHAT = '42'
const message = (text: string, chat = 42): TelegramUpdate => ({ update_id: 1, message: { chat: { id: chat }, text } })
const press = (data: string, chat = 42): TelegramUpdate => ({
  update_id: 2,
  callback_query: { id: 'cb1', data, message: { chat: { id: chat } } }
})
const words = { lesson_id_1: [word('alpha', 'lesson_id_1'), word('beta', 'lesson_id_1')] }

describe('handleUpdate', () => {
  it('/all_lessons sends the first page of lessons', async () => {
    const bot = makeBot(12)
    expect(await handleUpdate(bot, message('/all_lessons'), CHAT)).toBe(true)
    expect(bot.chat.sent).toHaveLength(1)
    expect(bot.chat.sent[0]).toMatchObject({ chatId: CHAT, text: '📚 Pick a lesson to begin:' })
    expect(bot.chat.sent[0]!.options.keyboard).toHaveLength(6)
  })

  it('accepts the command addressed to the bot by name', async () => {
    const bot = makeBot(1)
    expect(await handleUpdate(bot, message('/all_lessons@MyBot'), CHAT)).toBe(true)
  })

  it('ignores other text and other commands', async () => {
    const bot = makeBot(1)
    expect(await handleUpdate(bot, message('hello'), CHAT)).toBe(false)
    expect(await handleUpdate(bot, message('/start'), CHAT)).toBe(false)
    expect(bot.chat.sent).toEqual([])
  })

  it('ignores every update from another chat', async () => {
    const bot = makeBot(1)
    expect(await handleUpdate(bot, message('/all_lessons', 7), CHAT)).toBe(false)
    expect(await handleUpdate(bot, press('lesson_next_page', 7), CHAT)).toBe(false)
    expect(bot.chat.sent).toEqual([])
    expect(bot.chat.acked).toEqual([])
  })

  it('answers an empty lesson list with a Reload button', async () => {
    const bot = makeBot(0)
    await handleUpdate(bot, message('/all_lessons'), CHAT)
    expect(bot.chat.sent[0]!.options.keyboard).toEqual([[{ text: '🔄 Reload', callback_data: 'lesson_reload_action' }]])
  })

  it('acknowledges every button press, and Next / Previous page through the lessons', async () => {
    const bot = makeBot(25)
    await handleUpdate(bot, message('/all_lessons'), CHAT)
    await handleUpdate(bot, press('lesson_next_page'), CHAT)
    expect(bot.chat.acked).toEqual(['cb1'])
    expect(bot.chat.sent.at(-1)!.options.keyboard!.at(-1)![1]!.text).toBe('2 / 3')
    await handleUpdate(bot, press('lesson_previous_page'), CHAT)
    expect(bot.chat.sent.at(-1)!.options.keyboard!.at(-1)![1]!.text).toBe('1 / 3')
  })

  it('Back and Reload show the first page again', async () => {
    const bot = makeBot(25)
    await handleUpdate(bot, press('lesson_next_page'), CHAT)
    await handleUpdate(bot, press('back_to_lessons'), CHAT)
    await handleUpdate(bot, press('lesson_reload_action'), CHAT)
    expect(bot.chat.sent.map((m) => m.options.keyboard!.at(-1)![1]!.text)).toEqual(['2 / 3', '1 / 3', '1 / 3'])
  })

  it('no_action and unknown buttons do nothing but are acknowledged', async () => {
    const bot = makeBot(1)
    await handleUpdate(bot, press('no_action'), CHAT)
    await handleUpdate(bot, press('remember_word'), CHAT)
    expect(bot.chat.sent).toEqual([])
    expect(bot.chat.acked).toHaveLength(2)
  })

  it('picking a lesson confirms it, then Start Learning sends its words with a picture', async () => {
    const bot = makeBot(2, words)
    await handleUpdate(bot, press('lesson_lesson_id_1'), CHAT)
    expect(bot.chat.sent[0]!.text).toContain('Lesson picked')
    expect(bot.chat.sent[0]!.options.keyboard![0]!.map((b) => b.callback_data)).toEqual(['back_to_lessons', 'start_learning'])

    await handleUpdate(bot, press('start_learning'), CHAT)
    expect(bot.chat.sent[1]).toMatchObject({ kind: 'photo', photoUrl: 'https://img.test/lesson_id_1__alpha.png' })
    expect(bot.chat.sent[1]!.text).toContain('*ALPHA*')

    await handleUpdate(bot, press('next_word'), CHAT)
    expect(bot.chat.sent[2]!.text).toContain('*BETA*')
  })

  it('sends the word as text when its picture is missing', async () => {
    const bot = makeBot(2, words)
    bot.vocab.missingPictures.add('alpha')
    await handleUpdate(bot, press('lesson_lesson_id_1'), CHAT)
    await handleUpdate(bot, press('start_learning'), CHAT)
    expect(bot.chat.sent[1]).toMatchObject({ kind: 'text' })
    expect(bot.chat.sent[1]!.text).toContain('*ALPHA*')
  })

  it('adds the AI example and its translation to the word card', async () => {
    const bot = makeBot(2, words)
    bot.examples.example = { en: 'The alpha test is easy.', vi: 'Bài kiểm tra alpha dễ.' }
    await handleUpdate(bot, press('lesson_lesson_id_1'), CHAT)
    await handleUpdate(bot, press('start_learning'), CHAT)
    expect(bot.examples.asked).toEqual(['alpha'])
    expect(bot.examples.inputs[0]!.categoryTitle).toBe('Schools')
    expect(bot.chat.sent[1]).toMatchObject({ kind: 'photo' })
    expect(bot.chat.sent[1]!.text).toContain('✨ AI Ex\\. The *ALPHA* test is easy\\.\n🇻🇳 Bài kiểm tra alpha dễ\\.\n')
    expect(bot.chat.sent[1]!.text).not.toContain('📝 Ex')
  })

  it('still sends the word card, picture and buttons when the AI example fails, logging only the code', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const bot = makeBot(2, words)
      bot.examples.failWith = err(502, ErrorCode.GEMINI_ERROR, 'Could not generate an example.')
      await handleUpdate(bot, press('lesson_lesson_id_1'), CHAT)
      await handleUpdate(bot, press('start_learning'), CHAT)
      expect(bot.chat.sent[1]).toMatchObject({ kind: 'photo', photoUrl: 'https://img.test/lesson_id_1__alpha.png' })
      expect(bot.chat.sent[1]!.text).not.toContain('🤖')
      expect(bot.chat.sent[1]!.options.keyboard![0]!.map((b) => b.callback_data)).toEqual(['remember_word', 'next_word'])
      expect(log).toHaveBeenCalledWith('word example failed:', 'GEMINI_ERROR')
    } finally {
      log.mockRestore()
    }
  })

  it('sends the card without AI lines when the example generator is off', async () => {
    const bot = makeBot(2, words)
    await handleUpdate(bot, press('lesson_lesson_id_1'), CHAT)
    await handleUpdate(bot, press('start_learning'), CHAT)
    expect(bot.chat.sent[1]!.text).not.toContain('🤖')
  })

  it('after the last word sends the lesson-done message instead of starting over', async () => {
    const bot = makeBot(2, words)
    await handleUpdate(bot, press('lesson_lesson_id_1'), CHAT)
    for (const key of ['start_learning', 'next_word', 'next_word']) await handleUpdate(bot, press(key), CHAT)
    const done = bot.chat.sent.at(-1)!
    expect(done).toMatchObject({ kind: 'text', text: '🏆 Great job\\! You finished all *2* words of *Lesson 1*\\!\nTap Review again to practise them once more\\.' })
    expect(done.options.keyboard).toEqual([
      [
        { text: '⬅️ Back to Lessons', callback_data: 'back_to_lessons' },
        { text: '🔁 Review again', callback_data: 'review_lesson' }
      ]
    ])
    expect(bot.chat.sent.filter((m) => m.kind === 'photo').map((m) => m.text.split(' ')[0])).toEqual(['*ALPHA*', '*BETA*'])
  })

  it('Review again starts the lesson from its first word', async () => {
    const bot = makeBot(2, words)
    await handleUpdate(bot, press('lesson_lesson_id_1'), CHAT)
    for (const key of ['start_learning', 'next_word', 'next_word', 'review_lesson']) await handleUpdate(bot, press(key), CHAT)
    expect(bot.chat.sent.at(-1)!.text).toContain('*ALPHA*')
    expect(bot.chat.acked).toHaveLength(5)
  })

  it('Review again with no lesson selected asks to choose one', async () => {
    const bot = makeBot(2, words)
    await handleUpdate(bot, press('review_lesson'), CHAT)
    expect(bot.chat.sent[0]!.text).toContain('Pick a lesson first')
  })

  it('asks to choose a lesson when words are requested before any is selected', async () => {
    const bot = makeBot(2, words)
    await handleUpdate(bot, press('start_learning'), CHAT)
    expect(bot.chat.sent[0]!.text).toContain('Pick a lesson first')
  })

  it('selecting an unknown lesson sends nothing', async () => {
    const bot = makeBot(2, words)
    await handleUpdate(bot, press('lesson_missing'), CHAT)
    expect(bot.chat.sent).toEqual([])
  })
})
