import type { VocabularyRepository } from '../repositories/vocabulary.repository.ts'

export type VocabularyCheck = {
  /** `empty`: the store answered but has no lessons, or the first lesson has no words. */
  status: 'ok' | 'empty'
  lessonPages: number
  /** The first lesson and its first word; null when there is no lesson. `word` is null when the lesson has no words. */
  sample: { lessonId: string; lessonTitle: string; word: string | null; pictureFound: boolean } | null
  durationMs: number
}

/**
 * Reads the vocabulary store the way the bot does: the first lesson page, that lesson's first word, and the word's
 * picture. A failing read throws the repository's 502 `SUPABASE_ERROR`; a missing picture is only reported.
 * The picture URL is not returned: it contains the project URL, a secret binding.
 */
export async function checkVocabulary(vocab: VocabularyRepository): Promise<VocabularyCheck> {
  const started = Date.now()
  const done = (check: Omit<VocabularyCheck, 'durationMs'>): VocabularyCheck => ({ ...check, durationMs: Date.now() - started })

  const lesson = (await vocab.getLessonsPaging(1, 1))[0]
  if (!lesson) return done({ status: 'empty', lessonPages: 0, sample: null })
  const lessonPages = lesson.totalPages || 1
  const sample = { lessonId: lesson.id, lessonTitle: lesson.title }

  const word = (await vocab.getWordsPaging(lesson.id, 1, 1))[0]
  if (!word) return done({ status: 'empty', lessonPages, sample: { ...sample, word: null, pictureFound: false } })

  const pictureFound = (await vocab.getWordImageUrl(word)) !== null
  return done({ status: 'ok', lessonPages, sample: { ...sample, word: word.enWord, pictureFound } })
}
