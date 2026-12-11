/** `callback_data` values of the inline buttons, and the bot's commands. */
export const TelegramKeys = {
  ALL_LESSONS: 'all_lessons',
  LESSONS_RELOAD_ACTION: 'lesson_reload_action',
  NO_ACTION: 'no_action',
  LESSON_NEXT_PAGE: 'lesson_next_page',
  LESSON_PREVIOUS_PAGE: 'lesson_previous_page',
  BACK_TO_LESSONS: 'back_to_lessons',
  START_LEARNING: 'start_learning',
  REMEMBER_WORD: 'remember_word',
  NEXT_WORD: 'next_word',
  REVIEW_LESSON: 'review_lesson'
} as const

/** A button that selects a lesson carries `lesson_<id>`. */
export const LESSON_PREFIX = 'lesson_'

export const LESSON_PAGE_SIZE = 10
export const WORD_PAGE_SIZE = 1
