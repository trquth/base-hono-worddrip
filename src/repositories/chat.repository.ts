import type { InlineKeyboardButton } from '../models/vocabulary.ts'

export type ChatMessageOptions = { keyboard?: InlineKeyboardButton[][] }

/** The port to the chat the bot talks in. Text is MarkdownV2 built by the services. */
export abstract class ChatRepository {
  abstract sendText(chatId: string, markdown: string, options?: ChatMessageOptions): Promise<void>
  abstract sendPhoto(chatId: string, photoUrl: string, markdown: string, options?: ChatMessageOptions): Promise<void>
  /** Acknowledges a button press so the client stops its spinner. */
  abstract ackCallback(callbackQueryId: string): Promise<void>
}
