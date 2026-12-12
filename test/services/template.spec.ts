import { describe, expect, it } from 'vitest'
import { escapeMarkdownV2 } from '../../src/lib/telegram.ts'
import {
  highlightWordInSentence,
  lessonDoneText,
  lessonListKeyboard,
  selectedLessonText,
  wordMeaningText
} from '../../src/services/telegram-template.service.ts'
import { lesson, word } from '../helpers.ts'

describe('lessonListKeyboard', () => {
  it('puts two lessons per row and a Previous / page / Next row', () => {
    const rows = lessonListKeyboard({ currentPage: 2, totalPages: 3, data: [lesson(1), lesson(2), lesson(3)] })
    expect(rows.map((r) => r.length)).toEqual([2, 1, 3])
    expect(rows[0]![0]).toEqual({ text: '1. LESSON 1 (Bai 1)', callback_data: 'lesson_lesson_id_1' })
    expect(rows[2]!.map((b) => b.callback_data)).toEqual(['lesson_previous_page', 'no_action', 'lesson_next_page'])
    expect(rows[2]![1]!.text).toBe('2 / 3')
  })

  it('disables Previous on the first page and Next on the last', () => {
    const first = lessonListKeyboard({ currentPage: 1, totalPages: 1, data: [lesson(1)] }).at(-1)!
    expect(first.map((b) => b.callback_data)).toEqual(['no_action', 'no_action', 'no_action'])
  })

  it('offers Reload past the last page', () => {
    const rows = lessonListKeyboard({ currentPage: 3, totalPages: 2, data: [] })
    expect(rows).toEqual([[{ text: '🔄 Reload', callback_data: 'lesson_reload_action' }]])
  })
})

describe('MarkdownV2 text', () => {
  it('escapes every special character', () => {
    expect(escapeMarkdownV2('a_b*c[d](e)~f`g>h#i+j-k=l|m{n}o.p!q\\')).toBe(
      'a\\_b\\*c\\[d\\]\\(e\\)\\~f\\`g\\>h\\#i\\+j\\-k\\=l\\|m\\{n\\}o\\.p\\!q\\\\'
    )
  })

  it('escapes lesson titles', () => {
    const text = selectedLessonText({ ...lesson(1), title: 'Food (a-z)', viTitle: 'Do an.' })
    expect(text).toContain('*Food \\(a\\-z\\)*')
    expect(text).toContain('_Do an\\._')
  })

  it('highlights the word and its inflections in capitals', () => {
    expect(highlightWordInSentence('I train every day. Training helps.', 'train')).toBe('I *TRAIN* every day\\. *TRAINING* helps\\.')
    expect(highlightWordInSentence('Look it up now.', 'look it up')).toBe('*LOOK IT UP* now\\.')
  })

  it('renders the word card', () => {
    const text = wordMeaningText(word('sentence'))
    expect(text.startsWith('*SENTENCE* \\- _/ˈsɛn\\.təns/_\n')).toBe(true)
    expect(text).toContain('🔎 \\(noun\\) nghia \\(n\\.\\)')
    expect(text).toContain('📝 Ex\\. ')
    expect(text).not.toContain('🤖')
  })

  it('escapes the lesson title in the lesson-done text', () => {
    expect(lessonDoneText({ ...lesson(1), title: 'Food (a-z).' }, 12)).toBe(
      '🏆 Great job\\! You finished all *12* words of *Food \\(a\\-z\\)\\.*\\!\nTap Review again to practise them once more\\.'
    )
  })

  it('adds the AI example with the word highlighted and both lines escaped', () => {
    const text = wordMeaningText(word('sentence'), { en: 'Write one sentence (short)!', vi: 'Viết một câu (ngắn)!' })
    expect(text).toContain('✨ AI Ex\\. Write one *SENTENCE* \\(short\\)\\!\n🇻🇳 Viết một câu \\(ngắn\\)\\!\n')
    expect(text).not.toContain('📝 Ex')
  })
})
