// Set with `wrangler secret put`, so `wrangler types` does not know about them.
interface Env {
  /** Production only, e.g. `my-team.cloudflareaccess.com`. */
  ACCESS_TEAM_DOMAIN?: string
  /** Production only: the "Application Audience (AUD) Tag" of the Access application. */
  ACCESS_AUD?: string
  /** The secret part of the calendar address. Changing it cuts off everyone who has the old one. */
  ICS_TOKEN?: string
  /** Signs what Meta sends to the webhook. */
  WHATSAPP_APP_SECRET?: string
  /** Made up by us, and typed at Meta when registering the webhook. */
  WHATSAPP_VERIFY_TOKEN?: string
  /** Lets the bot send messages. */
  WHATSAPP_TOKEN?: string
  /** Meta's id of the bot's number, not the number itself. */
  WHATSAPP_PHONE_NUMBER_ID?: string
  /** Who the bot listens to: phones or WhatsApp user ids, separated by commas. */
  WHATSAPP_ALLOWLIST?: string
}
