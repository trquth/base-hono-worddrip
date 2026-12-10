import { describe, expect, it } from 'vitest'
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
    expect(bot.chat.sent[0]).toMatchObject({ chatId: CHAT, text: '⭐️ Please choose a lesson:' })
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
    expect(bot.chat.sent[0]!.text).toContain('You have selected the lesson')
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

  it('asks to choose a lesson when words are requested before any is selected', async () => {
    const bot = makeBot(2, words)
    await handleUpdate(bot, press('start_learning'), CHAT)
    expect(bot.chat.sent[0]!.text).toContain('Please choose a lesson first')
  })

  it('selecting an unknown lesson sends nothing', async () => {
    const bot = makeBot(2, words)
    await handleUpdate(bot, press('lesson_missing'), CHAT)
    expect(bot.chat.sent).toEqual([])
  })
})
