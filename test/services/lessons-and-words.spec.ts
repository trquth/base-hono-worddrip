import { describe, expect, it } from 'vitest'
import { getFirstLessonsPage, getNextLessonsPage, getPreviousLessonsPage, selectLesson } from '../../src/services/lesson.service.ts'
import { nextWord } from '../../src/services/word.service.ts'
import { makeBot, word } from '../helpers.ts'

describe('lesson paging', () => {
  it('walks forward and back through pages of 10', async () => {
    const { vocab, state } = makeBot(25)
    const first = await getFirstLessonsPage(vocab, state, 'c')
    expect(first).toMatchObject({ currentPage: 1, totalPages: 3 })
    expect(first.data).toHaveLength(10)

    expect((await getNextLessonsPage(vocab, state, 'c')).currentPage).toBe(2)
    const third = await getNextLessonsPage(vocab, state, 'c')
    expect(third.currentPage).toBe(3)
    expect(third.data).toHaveLength(5)

    expect((await getPreviousLessonsPage(vocab, state, 'c')).currentPage).toBe(2)
  })

  it('past the last page gives no data and currentPage = totalPages + 1', async () => {
    const { vocab, state } = makeBot(5)
    await getFirstLessonsPage(vocab, state, 'c')
    expect(await getNextLessonsPage(vocab, state, 'c')).toEqual({ currentPage: 2, totalPages: 1, data: [] })
  })

  it('previous never goes below page 1', async () => {
    const { vocab, state } = makeBot(25)
    await getFirstLessonsPage(vocab, state, 'c')
    expect((await getPreviousLessonsPage(vocab, state, 'c')).currentPage).toBe(1)
  })

  it('keeps each chat at its own page', async () => {
    const { vocab, state } = makeBot(25)
    await getFirstLessonsPage(vocab, state, 'a')
    await getNextLessonsPage(vocab, state, 'a')
    expect((await getNextLessonsPage(vocab, state, 'b')).currentPage).toBe(1 + 1)
  })
})

describe('selectLesson and nextWord', () => {
  const words = { lesson_id_1: [word('alpha', 'lesson_id_1'), word('beta', 'lesson_id_1')], lesson_id_2: [word('gamma', 'lesson_id_2')] }

  it('selecting an unknown or empty lesson selects nothing', async () => {
    const { vocab, state } = makeBot(2, words)
    expect(await selectLesson(vocab, state, 'c', 'nope')).toBeNull()
    expect(await selectLesson(vocab, state, 'c', '  ')).toBeNull()
    expect(await nextWord(vocab, state, 'c')).toBeNull()
  })

  it('serves words in order, then starts over', async () => {
    const { vocab, state } = makeBot(2, words)
    await selectLesson(vocab, state, 'c', 'lesson_id_1')
    expect((await nextWord(vocab, state, 'c'))?.enWord).toBe('alpha')
    expect((await nextWord(vocab, state, 'c'))?.enWord).toBe('beta')
    expect((await nextWord(vocab, state, 'c'))?.enWord).toBe('alpha')
  })

  it('switching lesson restarts at its first word', async () => {
    const { vocab, state } = makeBot(2, words)
    await selectLesson(vocab, state, 'c', 'lesson_id_1')
    await nextWord(vocab, state, 'c')
    await nextWord(vocab, state, 'c')
    await selectLesson(vocab, state, 'c', 'lesson_id_2')
    expect((await nextWord(vocab, state, 'c'))?.enWord).toBe('gamma')
  })
})
