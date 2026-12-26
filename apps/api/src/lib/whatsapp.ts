// WhatsApp Cloud API (Meta), with plain `fetch`. Only what the bot uses.
import { parsePhone } from '@studio-am/shared'
import { z } from 'zod'

/** A message she sent, as it travels through the queue. */
export interface BotMessage {
  /** Meta's id. The same message delivered twice has the same one. */
  id: string
  /** Where to answer: a phone, or the user id of someone whose phone is hidden. */
  from: { phone: string } | { userId: string }
  /** Missing in photos, audios, stickers… */
  text?: string
  forwarded: boolean
}

// Everything the bot does not need is left out, and unknown events simply have no messages.
const webhookSchema = z.object({
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            messages: z
              .array(
                z.object({
                  id: z.string(),
                  // Someone with a WhatsApp username may come without the phone, only with the id.
                  from: z.string().optional(),
                  from_user_id: z.string().optional(),
                  text: z.object({ body: z.string() }).optional(),
                  context: z
                    .object({
                      forwarded: z.boolean().optional(),
                      frequently_forwarded: z.boolean().optional(),
                    })
                    .optional(),
                }),
              )
              .optional(),
          }),
        }),
      ),
    }),
  ),
})

/**
 * The messages from people in `allowlist` (phones or user ids, separated by commas). Everything else
 * is dropped here: other senders, and events such as "delivered" and "read".
 */
export function readMessages(payload: unknown, allowlist: string): BotMessage[] {
  const parsed = webhookSchema.safeParse(payload)
  if (!parsed.success) return []

  // Meta sends some Brazilian mobiles without the extra 9. parsePhone evens out both sides.
  const allowed = new Set(
    allowlist
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry !== '')
      .map((entry) => parsePhone(entry) ?? entry),
  )
  const messages = parsed.data.entry.flatMap(({ changes }) =>
    changes.flatMap(({ value }) => value.messages ?? []),
  )
  return messages.flatMap(({ id, from: phone, from_user_id: userId, text, context }) => {
    const normalized = phone && parsePhone(`+${phone}`)
    const isAllowed =
      (normalized !== undefined && allowed.has(normalized)) ||
      (userId !== undefined && allowed.has(userId))
    const from = phone ? { phone } : userId ? { userId } : undefined
    if (!isAllowed || !from) return []
    return [
      {
        id,
        from,
        text: text?.body,
        forwarded: Boolean(context?.forwarded || context?.frequently_forwarded),
      },
    ]
  })
}

/**
 * Whether Meta signed this body with our app secret. The body must be the exact bytes received:
 * reading it as JSON and writing it again could change them.
 */
export async function isSignedByMeta(
  body: ArrayBuffer,
  signature: string | undefined,
  appSecret: string,
): Promise<boolean> {
  const hex = /^sha256=([0-9a-f]{64})$/.exec(signature ?? '')?.[1]
  if (!hex) return false
  const algorithm = { name: 'HMAC', hash: 'SHA-256' }
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(appSecret),
    algorithm,
    false,
    ['verify'],
  )
  const bytes = Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16))
  // `verify` takes the same time for any wrong signature, unlike comparing two texts.
  return crypto.subtle.verify(algorithm, key, bytes, body)
}

const API = 'https://graph.facebook.com/v27.0'

/** Answers her. Meta only allows free text within 24 hours of her last message. */
export async function sendText(env: Env, to: BotMessage['from'], body: string): Promise<void> {
  const { WHATSAPP_TOKEN: token, WHATSAPP_PHONE_NUMBER_ID: numberId } = env
  if (!token || !numberId) throw new Error('WhatsApp is not configured')

  const response = await fetch(`${API}/${numberId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      ...('phone' in to ? { to: to.phone } : { recipient: to.userId }),
      type: 'text',
      text: { body, preview_url: false },
    }),
  })
  if (response.ok) return
  // Only the code: the full error may repeat her number, and this ends up in the logs.
  const error = await response.json<{ error?: { code?: number } }>().catch(() => null)
  throw new Error(`WhatsApp refused the message: ${response.status}, code ${error?.error?.code}`)
}
