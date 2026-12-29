/**
 * Telegram Bot API utilities
 */
import { APP_BRAND } from "@/lib/brand"

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID

if (!TELEGRAM_BOT_TOKEN) {
  console.warn('TELEGRAM_BOT_TOKEN is not set')
}

if (!TELEGRAM_CHAT_ID) {
  console.warn('TELEGRAM_CHAT_ID is not set')
}

const TELEGRAM_API_URL = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}`

export interface TelegramMessageOptions {
  parse_mode?: 'HTML' | 'Markdown' | 'MarkdownV2'
  disable_notification?: boolean
}

/**
 * Send a message via Telegram Bot API
 */
export async function sendTelegramMessage(
  message: string,
  options: TelegramMessageOptions = {}
): Promise<boolean> {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
    console.error('Telegram credentials not configured')
    return false
  }

  try {
    const response = await fetch(`${TELEGRAM_API_URL}/sendMessage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text: message,
        parse_mode: options.parse_mode || 'HTML',
        disable_notification: options.disable_notification || false,
      }),
    })

    if (!response.ok) {
      let errorBody: unknown = null
      try {
        errorBody = await response.json()
      } catch {
        try {
          errorBody = await response.text()
        } catch {
          errorBody = null
        }
      }
      console.error('Telegram API error:', {
        status: response.status,
        statusText: response.statusText,
        errorBody,
      })
      return false
    }

    return true
  } catch (error) {
    console.error('Error sending Telegram message:', error)
    return false
  }
}

/**
 * Format a reminder message for missing weight
 */
export function formatWeightReminder(): string {
  return `📊 <b>${APP_BRAND.name} Reminder</b>

Your morning weight hasn't been logged yet today. Please log your weight!`
}

/**
 * Format a reminder message for incomplete entry
 */
export function formatIncompleteReminder(missingFields: string[]): string {
  const fieldsList = missingFields.map((field) => `• ${field}`).join('\n')
  
  return `📊 <b>${APP_BRAND.name} Reminder</b>

Your entry is incomplete. Missing fields:
${fieldsList}

Complete your entry to stay on track!`
}

export function formatDailyAssessmentReport(
  dateLabel: string,
  missingItems: string[]
): string {
  if (missingItems.length === 0) {
    return `✅ <b>${APP_BRAND.name} Daily Check</b>
<code>${dateLabel}</code>

All essentials are logged. You are clear.`
  }

  const list = missingItems.map((item) => `• ${item}`).join("\n")

  return `🧠 <b>${APP_BRAND.name} Daily Check</b>
<code>${dateLabel}</code>

Finish these today:
${list}`
}
