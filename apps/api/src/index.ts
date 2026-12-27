import { app } from './app'
import { handleQueue } from './bot/queue'
import type { BotMessage } from './lib/telegram'

export type { AppType } from './app'

/** What Cloudflare calls: `fetch` for each request, `queue` for the messages the webhook stored. */
export default { fetch: app.fetch, queue: handleQueue } satisfies ExportedHandler<Env, BotMessage>
