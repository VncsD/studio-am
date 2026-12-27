// Brings the messages of the development bot to `wrangler dev`: `pnpm bot:dev`, next to `pnpm dev`.
// Telegram cannot reach this computer, so instead of waiting for the webhook this script asks for
// new messages and delivers each one to the local webhook, as Telegram would.
// Never use the production bot: Telegram refuses this while a bot has a webhook.
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

const WEBHOOK = 'http://localhost:8787/webhook/telegram'

const vars = parseEnv(readFileSync(new URL('../apps/api/.dev.vars', import.meta.url), 'utf8'))
const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret } = vars
if (!token || !secret) {
  console.error('Fill in TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET in apps/api/.dev.vars')
  process.exit(1)
}

const wait = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000))

// The same kinds the webhook asks for: messages and taps on the buttons.
const kinds = encodeURIComponent(JSON.stringify(['message', 'callback_query']))

let offset = 0
console.log('Waiting for messages…')
while (true) {
  // Telegram holds the request for up to 30 seconds, until there is a message.
  // Errors are not printed whole: the address contains the token.
  const answer = await fetch(
    `https://api.telegram.org/bot${token}/getUpdates?timeout=30&offset=${offset}&allowed_updates=${kinds}`,
  )
    .then((response) => response.json())
    .catch(() => null)
  if (!answer) {
    console.error('Telegram could not be reached, trying again')
    await wait(5)
    continue
  }
  if (!answer.ok) {
    console.error(`Telegram refused: ${answer.error_code} ${answer.description}`)
    // Too many requests, or a problem on their side: it passes. A wrong token does not.
    if (answer.error_code !== 429 && answer.error_code < 500) process.exit(1)
    await wait(answer.parameters?.retry_after ?? 5)
    continue
  }

  for (const update of answer.result) {
    const response = await fetch(WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret },
      body: JSON.stringify(update),
    }).catch(() => null)
    console.log(`Message ${update.update_id}: ${response?.status ?? 'is `pnpm dev` running?'}`)
    // Not delivered: stop here, and ask Telegram for the same message again.
    if (!response?.ok) {
      await wait(5)
      break
    }
    offset = update.update_id + 1
  }
}
