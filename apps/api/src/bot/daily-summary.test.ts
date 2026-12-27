// The 08:00 summary, from the cron to her chat (docs/02-architecture.md, "Daily summary").
import { env } from 'cloudflare:workers'
import { expect, it, vi } from 'vitest'
import { addCustomer, CARLA, mock, setupBot } from '../../test/bot'
import { createDb } from '../db/client'
import { changeOrder, createOrder } from '../db/orders'
import { deliver } from '../domain/orders'
import { type DailySummary, scheduleSummary } from './daily-summary'
import { handleQueue } from './queue'

const HER = 900000001
const bindings = {
  ...env,
  TELEGRAM_BOT_TOKEN: 'fictional-token',
  TELEGRAM_ALLOWED_USER_IDS: `900000002, ${HER}`,
  TELEGRAM_OWNER_USER_ID: String(HER),
}
// 08:00 in São Paulo, on a Sunday.
const EIGHT = Date.UTC(2027, 0, 31, 11)

setupBot()

const save = async (description: string, dueDate: string, deposit?: number) =>
  createOrder(
    createDb(env.DB),
    {
      customer: { id: CARLA },
      description,
      dueDate,
      duePeriod: 'afternoon',
      ...(deposit && { deposit: { amountCents: deposit, paidOn: '2027-01-20' } }),
    },
    'app',
  )

/** Runs the cron, and then the queue with what it stored. */
const morning = async (overrides: object = {}) => {
  const send = vi.fn(async (_: DailySummary) => {})
  const testEnv = { ...bindings, BOT_QUEUE: { send }, ...overrides } as unknown as Env
  await scheduleSummary({ scheduledTime: EIGHT } as ScheduledController, testEnv)
  const retry = vi.fn()
  const messages = send.mock.calls.map(([body]) => ({ body, attempts: 1, retry }))
  await handleQueue({ messages } as unknown as MessageBatch<DailySummary>, testEnv)
  return { willRetry: retry.mock.calls.length > 0 }
}

it('lists the open orders of today and of the next two days, only to her', async () => {
  await addCustomer(CARLA, 'Carla', '+5500900000001')
  await save('Atrasado', '2027-01-30')
  await save('Bolo de hoje', '2027-01-31', 9000)
  await save('Torta de terça', '2027-02-02')
  await save('Longe demais', '2027-02-03')
  const delivered = await save('Já entregue', '2027-01-31')
  await changeOrder(createDb(env.DB), delivered, 'app', (order) => deliver(order, new Date()))

  await morning()

  expect(mock.sent).toHaveLength(1)
  expect(mock.sent[0]).toMatchObject({
    chatId: HER,
    text: [
      '☀️ Bom dia! Pedidos de hoje (1)',
      '• tarde · Carla · Bolo de hoje · pago R$ 90,00',
      'Próximas 48h (1)',
      '• ter, tarde · Carla · Torta de terça · nenhum valor pago',
    ].join('\n'),
  })
})

it('sends nothing when there is no order', async () => {
  expect((await morning()).willRetry).toBe(false)
  expect(mock.sent).toEqual([])
})

it('tries again when Telegram fails, and then sends it only once', async () => {
  await addCustomer(CARLA, 'Carla', '+5500900000001')
  await save('Bolo de hoje', '2027-01-31')

  mock.telegramDown = true
  expect((await morning()).willRetry).toBe(true)
  mock.telegramDown = false
  await morning()
  await morning()

  expect(mock.sent).toHaveLength(1)
})

it.each([
  ['is not set', undefined],
  ['is not on the allowlist', '900000003'],
])('goes to nobody when the owner %s', async (_, owner) => {
  await addCustomer(CARLA, 'Carla', '+5500900000001')
  await save('Bolo de hoje', '2027-01-31')

  await morning({ TELEGRAM_OWNER_USER_ID: owner })

  expect(mock.sent).toEqual([])
})
