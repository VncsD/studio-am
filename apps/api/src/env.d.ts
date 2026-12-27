// Set with `wrangler secret put`, so `wrangler types` does not know about them.
interface Env {
  /** Production only, e.g. `my-team.cloudflareaccess.com`. */
  ACCESS_TEAM_DOMAIN?: string
  /** Production only: the "Application Audience (AUD) Tag" of the Access application. */
  ACCESS_AUD?: string
  /** The secret part of the calendar address. Changing it cuts off everyone who has the old one. */
  ICS_TOKEN?: string
  /** The bot's password, from BotFather. Lets it send messages. */
  TELEGRAM_BOT_TOKEN?: string
  /** Made up by us. Telegram repeats it in every request to the webhook. */
  TELEGRAM_WEBHOOK_SECRET?: string
  /** Who the bot listens to: Telegram user ids, separated by commas. */
  TELEGRAM_ALLOWED_USER_IDS?: string
  /** Pays for the calls to Claude. Without it, the bot tells her to use the app. */
  ANTHROPIC_API_KEY?: string
  /** The pastry chef's Telegram user id: the daily summary goes only to her. */
  TELEGRAM_OWNER_USER_ID?: string
}
