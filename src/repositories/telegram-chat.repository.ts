import { answerCallbackQuery, sendMessage, sendPhoto } from '../lib/telegram.ts'
import { ChatRepository, type ChatMessageOptions } from './chat.repository.ts'

export class TelegramChatRepository extends ChatRepository {
  constructor(private readonly botToken: string) {
    super()
  }

  async sendText(chatId: string, markdown: string, options: ChatMessageOptions = {}): Promise<void> {
    await sendMessage(this.botToken, chatId, markdown, { parseMode: 'MarkdownV2', ...(options.keyboard ? { keyboard: options.keyboard } : {}) })
  }

  async sendPhoto(chatId: string, photoUrl: string, markdown: string, options: ChatMessageOptions = {}): Promise<void> {
    await sendPhoto(this.botToken, chatId, photoUrl, markdown, { parseMode: 'MarkdownV2', ...(options.keyboard ? { keyboard: options.keyboard } : {}) })
  }

  async ackCallback(callbackQueryId: string): Promise<void> {
    await answerCallbackQuery(this.botToken, callbackQueryId)
  }
}
