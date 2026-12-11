import type { LessonModel, WordModel } from '../src/models/vocabulary.ts'
import {
  InMemoryChatRepository,
  InMemoryExampleRepository,
  InMemoryStateRepository,
  InMemoryVocabularyRepository
} from '../src/common/testing/fakes.ts'

export const lesson = (n: number): LessonModel => ({
  id: `lesson_id_${n}`,
  title: `Lesson ${n}`,
  viTitle: `Bai ${n}`,
  sort: n,
  totalWord: 3
})

export const word = (enWord: string, category = 'schools'): WordModel => ({
  enWord,
  meaning: 'nghia (n.)',
  phonetic: '/ˈsɛn.təns/',
  sentenceEn: `I train every day. We are ${enWord}.`,
  sentenceVi: 'vi',
  audio: '',
  picture: `${enWord}.png`,
  enPosition: 'noun',
  category,
  categoryTitle: 'Schools',
  viCategoryTitle: 'Truong',
  totalPages: 0
})

export function makeBot(lessonCount = 0, words: Record<string, WordModel[]> = {}) {
  const lessons = Array.from({ length: lessonCount }, (_, i) => lesson(i + 1))
  return {
    chat: new InMemoryChatRepository(),
    state: new InMemoryStateRepository(),
    vocab: new InMemoryVocabularyRepository(lessons, words),
    examples: new InMemoryExampleRepository()
  }
}
