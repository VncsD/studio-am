import { app } from './app'
import { BACKUP_CRON, saveBackup } from './backup'
import { type DailySummary, scheduleSummary } from './bot/daily-summary'
import { handleQueue } from './bot/queue'
import type { BotMessage } from './lib/telegram'

export type { AppType } from './app'

/**
 * What Cloudflare calls: `fetch` for each request, `queue` for what is waiting for the bot, and
 * `scheduled` at the times set in wrangler.toml.
 */
export default {
  fetch: app.fetch,
  queue: handleQueue,
  scheduled: (controller, env) =>
    controller.cron === BACKUP_CRON
      ? saveBackup(controller, env)
      : scheduleSummary(controller, env),
} satisfies ExportedHandler<Env, BotMessage | DailySummary>
