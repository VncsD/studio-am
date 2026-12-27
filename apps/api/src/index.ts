import { app } from './app'
import { type DailySummary, scheduleSummary } from './bot/daily-summary'
import { handleQueue } from './bot/queue'
import type { BotMessage } from './lib/telegram'

export type { AppType } from './app'

/**
 * What Cloudflare calls: `fetch` for each request, `queue` for what is waiting for the bot, and
 * `scheduled` at the time set in wrangler.toml.
 */
export default {
  fetch: app.fetch,
  queue: handleQueue,
  scheduled: scheduleSummary,
} satisfies ExportedHandler<Env, BotMessage | DailySummary>
