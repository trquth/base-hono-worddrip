import { describe, expect, it } from 'vitest'
import { ensureSelectedLesson, getAllLessons, getFirstLessonsPage, getNextLessonsPage, getPreviousLessonsPage, selectLesson } from '../../src/services/lesson.service.ts'
import { getLessonWords, nextWord, nextWordInCourse, resetLessonProgress } from '../../src/services/word.service.ts'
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
  type Vocab = ReturnType<typeof makeBot>['vocab']
  type State = ReturnType<typeof makeBot>['state']
  const next = async (vocab: Vocab, state: State) => {
    const r = await nextWord(vocab, state, 'c')
    return r.kind === 'word' ? r.word.enWord : r.kind === 'done' ? `done:${r.total}` : r.kind
  }

  it('selecting an unknown or empty lesson selects nothing', async () => {
    const { vocab, state } = makeBot(2, words)
    expect(await selectLesson(vocab, state, 'c', 'nope')).toBeNull()
    expect(await selectLesson(vocab, state, 'c', '  ')).toBeNull()
    expect(await nextWord(vocab, state, 'c')).toEqual({ kind: 'no-lesson' })
    expect(await resetLessonProgress(state, 'c')).toBe(false)
  })

  it('serves each word once, in order, then says the lesson is done (and keeps saying so)', async () => {
    const { vocab, state } = makeBot(2, words)
    await selectLesson(vocab, state, 'c', 'lesson_id_1')
    expect([await next(vocab, state), await next(vocab, state), await next(vocab, state), await next(vocab, state)]).toEqual([
      'alpha',
      'beta',
      'done:2',
      'done:2'
    ])
    const done = await nextWord(vocab, state, 'c')
    expect(done).toMatchObject({ kind: 'done', lesson: { id: 'lesson_id_1', title: 'Lesson 1' } })
  })

  it('saves the shown words per chat and lesson', async () => {
    const { vocab, state } = makeBot(2, words)
    await selectLesson(vocab, state, 'c', 'lesson_id_1')
    await next(vocab, state)
    expect(await state.get('word-progress:c:lesson_id_1')).toEqual({ currentPage: 1, totalPages: 2, seen: ['alpha'] })
  })

  it('never repeats a word that appears twice in the lesson', async () => {
    const dup = { lesson_id_1: [word('alpha', 'lesson_id_1'), word('Alpha ', 'lesson_id_1'), word('beta', 'lesson_id_1')] }
    const { vocab, state } = makeBot(1, dup)
    await selectLesson(vocab, state, 'c', 'lesson_id_1')
    expect([await next(vocab, state), await next(vocab, state), await next(vocab, state)]).toEqual(['alpha', 'beta', 'done:2'])
  })

  it('resumes a lesson where it stopped after switching to another one', async () => {
    const { vocab, state } = makeBot(2, words)
    await selectLesson(vocab, state, 'c', 'lesson_id_1')
    expect(await next(vocab, state)).toBe('alpha')
    await selectLesson(vocab, state, 'c', 'lesson_id_2')
    expect(await next(vocab, state)).toBe('gamma')
    await selectLesson(vocab, state, 'c', 'lesson_id_1')
    expect(await next(vocab, state)).toBe('beta')
  })

  it('resetLessonProgress restarts only the selected lesson', async () => {
    const { vocab, state } = makeBot(2, words)
    await selectLesson(vocab, state, 'c', 'lesson_id_2')
    await next(vocab, state)
    await selectLesson(vocab, state, 'c', 'lesson_id_1')
    await next(vocab, state)
    await next(vocab, state)
    expect(await resetLessonProgress(state, 'c')).toBe(true)
    expect(await next(vocab, state)).toBe('alpha')
    await selectLesson(vocab, state, 'c', 'lesson_id_2')
    expect(await next(vocab, state)).toBe('done:1')
  })

  it('a lesson without words is done at once', async () => {
    const { vocab, state } = makeBot(3, words)
    await selectLesson(vocab, state, 'c', 'lesson_id_3')
    expect(await next(vocab, state)).toBe('done:0')
  })
})

describe('getLessonWords', () => {
  it('pages a lesson with picture URLs, without touching state', async () => {
    const { vocab, state } = makeBot(1, { lesson_id_1: [word('alpha'), word('beta'), word('gamma')] })
    vocab.missingPictures.add('gamma')
    const second = await getLessonWords(vocab, 'lesson_id_1', 2, 2)
    expect(second).toMatchObject({ currentPage: 2, totalPages: 2, words: [{ enWord: 'gamma', pictureUrl: null }] })
    expect(second?.words[0]).not.toHaveProperty('totalPages')
    expect(state.values.size).toBe(0)
  })

  it('works out totalPages from the lesson past the last page, and is null for an unknown lesson', async () => {
    const { vocab } = makeBot(1, { lesson_id_1: [word('alpha')] })
    expect(await getLessonWords(vocab, 'lesson_id_1', 9, 2)).toMatchObject({ currentPage: 9, totalPages: 2, words: [] })
    expect(await getLessonWords(vocab, 'missing', 1, 10)).toBeNull()
  })
})

describe('getAllLessons', () => {
  it('collects every page, exactly 100 included, and stops at the last one', async () => {
    const { vocab } = makeBot(100)
    const result = await getAllLessons(vocab)
    expect(result.total).toBe(100)
    expect(result.lessons[99]).toEqual({ id: 'lesson_id_100', title: 'Lesson 100', viTitle: 'Bai 100', sort: 100, totalWord: 3 })
  })

  it('is empty without lessons', async () => {
    expect(await getAllLessons(makeBot(0).vocab)).toEqual({ total: 0, lessons: [] })
  })
})

describe('ensureSelectedLesson', () => {
  it('keeps the selected lesson, else selects the first, else null when there are no lessons', async () => {
    const { vocab, state } = makeBot(2)
    expect(await ensureSelectedLesson(vocab, state, 'c')).toMatchObject({ id: 'lesson_id_1' })
    await selectLesson(vocab, state, 'c', 'lesson_id_2')
    expect(await ensureSelectedLesson(vocab, state, 'c')).toMatchObject({ id: 'lesson_id_2' })
    const empty = makeBot()
    expect(await ensureSelectedLesson(empty.vocab, empty.state, 'c')).toBeNull()
  })
})

describe('nextWordInCourse', () => {
  const name = (r: Awaited<ReturnType<typeof nextWordInCourse>>) =>
    r.kind === 'word' ? r.word.enWord : r.kind === 'done' ? `done:${r.total}` : r.kind
  const course = () =>
    makeBot(3, {
      lesson_id_1: [word('alpha', 'lesson_id_1'), word('beta', 'lesson_id_1')],
      lesson_id_3: [word('gamma', 'lesson_id_3')]
    })

  it('serves the selected lesson, skips an empty one, then starts the course again with every lesson reset', async () => {
    const { vocab, state } = course()
    const got: string[] = []
    for (let i = 0; i < 5; i++) got.push(name(await nextWordInCourse(vocab, state, 'c')))
    expect(got).toEqual(['alpha', 'beta', 'gamma', 'alpha', 'beta'])
    expect(await state.get('selected-lesson:c')).toMatchObject({ id: 'lesson_id_1' })
    expect(await state.get('word-progress:c:lesson_id_3')).toEqual({ currentPage: 0, totalPages: 0, seen: [] })
  })

  it('continues from a lesson finished with the button', async () => {
    const { vocab, state } = course()
    await selectLesson(vocab, state, 'c', 'lesson_id_1')
    await nextWord(vocab, state, 'c')
    await nextWord(vocab, state, 'c')
    expect((await nextWord(vocab, state, 'c')).kind).toBe('done')
    expect(name(await nextWordInCourse(vocab, state, 'c'))).toBe('gamma')
    expect(await state.get('selected-lesson:c')).toMatchObject({ id: 'lesson_id_3' })
  })

  it('answers done when no lesson has a word, and no-lesson when there are no lessons', async () => {
    const empty = makeBot(2)
    expect(name(await nextWordInCourse(empty.vocab, empty.state, 'c'))).toBe('done:0')
    const none = makeBot()
    expect(name(await nextWordInCourse(none.vocab, none.state, 'c'))).toBe('no-lesson')
  })
})
