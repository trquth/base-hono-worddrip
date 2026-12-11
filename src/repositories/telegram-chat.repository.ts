import { ErrorCode, err } from '../common/http/error-code.ts'
import { sendTelegramMessage, type BuzzCredentials } from '../lib/buzz.ts'
import { answerCallbackQuery } from '../lib/telegram.ts'
import { ChatRepository, type ChatMessageOptions } from './chat.repository.ts'

/**
 * The bot's chat. Messages go out through the buzz notifier with our bot (so button presses still reach our webhook);
 * answering a pressed button is a direct Bot API call, which buzz does not offer.
 */
export class TelegramChatRepository extends ChatRepository {
  constructor(
    private readonly botToken: string,
    private readonly buzz: BuzzCredentials
  ) {
    super()
  }

  sendText(chatId: string, markdown: string, options: ChatMessageOptions = {}): Promise<void> {
    return this.send(chatId, markdown, undefined, options)
  }

  sendPhoto(chatId: string, photoUrl: string, markdown: string, options: ChatMessageOptions = {}): Promise<void> {
    return this.send(chatId, markdown, photoUrl, options)
  }

  async ackCallback(callbackQueryId: string): Promise<void> {
    await answerCallbackQuery(this.botToken, callbackQueryId)
  }

  private async send(chatId: string, markdown: string, photoUrl: string | undefined, options: ChatMessageOptions): Promise<void> {
    const apiKey = this.buzz.apiKey.trim()
    if (apiKey === '' || apiKey === 'disabled') {
      throw err(503, ErrorCode.NOT_CONFIGURED, 'Message sending is not configured.')
    }
    await sendTelegramMessage(
      { baseUrl: this.buzz.baseUrl, apiKey },
      {
        botToken: this.botToken,
        chatId,
        markdown,
        ...(photoUrl ? { photoUrl } : {}),
        ...(options.keyboard ? { keyboard: options.keyboard } : {})
      }
    )
  }
}
