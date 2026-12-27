// Logging an order by message, end to end through the queue (docs/04-bot.md, "Answering the bot"
// and "Create an order"). Telegram and Claude are always mocked; D1 is real and local.
import { env } from 'cloudflare:workers'
import type { InterpretedMessage } from '@studio-am/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BotMessage } from '../lib/telegram'
import { handleQueue } from './queue'

const bindings = {
  ...env,
  TELEGRAM_BOT_TOKEN: 'fictional-token',
  ANTHROPIC_API_KEY: 'fictional-api-key',
}

const HER = 900000001
const DEV = 900000002
const CARLA = '01BX5ZZKBKACTAV9WEVGEMMVR1'
const CARLA_SOUZA = '01BX5ZZKBKACTAV9WEVGEMMVR2'
// 01:30 UTC on February 1st: still Sunday, January 31, in São Paulo.
const START = Date.UTC(2027, 1, 1, 1, 30)

interface Sent {
  chatId: number
  text: string
  buttons: { text: string; callback_data: string }[]
}

let sent: Sent[] = []
let llm: (InterpretedMessage | Response)[] = []
let llmRequests: Record<string, unknown>[] = []
let telegramDown = false
let updateId = 0

const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init)
  const body = (await request.json()) as {
    model?: string
    chat_id: number
    text: string
    reply_markup?: { inline_keyboard: Sent['buttons'][] }
  }
  if (request.url.startsWith('https://api.anthropic.com/')) {
    llmRequests.push(body)
    const next = llm.length > 1 ? llm.shift() : llm[0]
    if (!next) throw new Error('unexpected call to the LLM')
    if (next instanceof Response) return next.clone()
    return Response.json({
      id: 'msg_fictional',
      type: 'message',
      role: 'assistant',
      model: body.model,
      content: [{ type: 'text', text: JSON.stringify(next) }],
      stop_reason: 'end_turn',
      stop_sequence: null,
      usage: { input_tokens: 700, output_tokens: 80 },
    })
  }
  if (telegramDown) return Response.json({ ok: false }, { status: 500 })
  if (request.url.endsWith('/sendMessage')) {
    sent.push({
      chatId: body.chat_id,
      // Intl puts a non-breaking space after "R$".
      text: body.text.replaceAll('\u00a0', ' '),
      buttons: body.reply_markup?.inline_keyboard.flat() ?? [],
    })
  }
  return Response.json({ ok: true, result: { message_id: 1, date: Math.floor(Date.now() / 1000) } })
}

const deliver = async (body: BotMessage, attempts = 1) => {
  const retry = vi.fn()
  const queued = { id: 'queue-1', timestamp: new Date(), attempts, body, ack: vi.fn(), retry }
  const batch = { queue: 'messages', messages: [queued], ackAll: vi.fn(), retryAll: retry }
  await handleQueue(batch as unknown as MessageBatch<BotMessage>, bindings).catch(() => {})
}

const tick = (seconds = 10) => vi.setSystemTime(Date.now() + seconds * 1000)
const last = (chatId = HER) => sent.filter((message) => message.chatId === chatId).at(-1) as Sent
const message = (content: Partial<BotMessage>, chatId = HER): BotMessage => {
  tick()
  return { updateId: ++updateId, chatId, sentAt: new Date().toISOString(), ...content }
}
const say = async (text: string, chatId = HER) => {
  await deliver(message({ text }, chatId))
  return last(chatId)
}
const button = (label: string, chatId = HER) => {
  const found = last(chatId).buttons.find(({ text }) => text.toLowerCase().includes(label))
  if (!found) throw new Error(`no button "${label}" below: ${last(chatId).text}`)
  return found.callback_data
}
const tap = async (data: string, chatId = HER) => {
  await deliver(message({ tap: { id: `tap-${updateId}`, data } }, chatId))
  return last(chatId)
}

const order = (changes: Partial<InterpretedMessage> = {}): InterpretedMessage => ({
  intent: 'create_order',
  customerName: 'Carla',
  customerPhone: null,
  description: 'Bolo + 100 docinhos',
  dueDate: { kind: 'days_from_today', days: 1 },
  duePeriod: 'afternoon',
  payment: { kind: 'paid', amount: '90' },
  ...changes,
})

const rows = async (sql: string) => (await env.DB.prepare(sql).all()).results
const orders = () =>
  rows(`select c.name, c.phone, o.description, o.due_date, o.due_period, o.status, o.source,
          p.amount_cents, p.kind
        from orders o join customers c on c.id = o.customer_id
        left join order_payments p on p.order_id = o.id order by o.id`)
const addCustomer = (id: string, name: string, phone: string | null) =>
  env.DB.prepare(
    `insert into customers (id, name, phone, created_at, updated_at) values (?, ?, ?, ?, ?)`,
  )
    .bind(id, name, phone, '2027-01-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z')
    .run()

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(START)
  sent = []
  llm = []
  llmRequests = []
  telegramDown = false
  vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  for (const table of [
    'order_payments',
    'orders',
    'customers',
    'pending_actions',
    'processed_messages',
    'llm_usage',
  ]) {
    await env.DB.prepare(`delete from ${table}`).run()
  }
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('with a customer on record', () => {
  beforeEach(async () => {
    await addCustomer(CARLA, 'Carla', '+5500900000001')
  })

  it('saves only on confirm: the order, the deposit in cents and nothing in the cash book', async () => {
    llm = [order()]
    const summary = await say('Carla, bolo + 100 docinhos, amanhã à tarde, 90 reais')

    expect(summary.text).toContain('seg, 01/02')
    expect(summary.text).toContain('R$ 90,00')
    expect(await orders()).toEqual([])

    await tap(button('confirmar'))

    expect(await orders()).toEqual([
      {
        name: 'Carla',
        phone: '+5500900000001',
        description: 'Bolo + 100 docinhos',
        due_date: '2027-02-01',
        due_period: 'afternoon',
        status: 'open',
        source: 'bot',
        amount_cents: 9000,
        kind: 'deposit',
      },
    ])
    expect(await rows('select * from ledger_entries')).toEqual([])
    // Cost guards: Haiku, a token limit, the usage log, and no LLM for the button.
    expect(llmRequests).toHaveLength(1)
    expect(llmRequests[0]).toMatchObject({
      model: expect.stringContaining('haiku'),
      max_tokens: expect.any(Number),
    })
    expect(await rows('select day, calls, input_tokens, output_tokens from llm_usage')).toEqual([
      { day: '2027-01-31', calls: 1, input_tokens: 700, output_tokens: 80 },
    ])
  })

  it('asks for the period and the payment, and takes only an option as the answer', async () => {
    llm = [order({ duePeriod: null, payment: { kind: 'not_mentioned' } })]
    await say('Carla, bolo + 100 docinhos, amanhã')
    await say('  TARDE ')
    await tap(button('ainda não'))

    expect(last().text).toContain('Nenhum valor pago')
    expect((await say('pode ser')).buttons.length).toBeGreaterThan(0)
    expect(await orders()).toEqual([])

    await say('✅')

    expect(await orders()).toMatchObject([{ due_period: 'afternoon', amount_cents: null }])
  })

  it('turns the amount she types after "sim" into cents', async () => {
    llm = [order({ payment: { kind: 'not_mentioned' } })]
    await say('Carla, bolo, amanhã à tarde')
    await tap(button('sim'))
    await say('1.250,50')
    await say('confirmar')

    expect(await orders()).toMatchObject([{ amount_cents: 125050, kind: 'deposit' }])
  })

  it('changes nothing on a button of an old question, and says so', async () => {
    llm = [order()]
    await say('Carla, bolo, amanhã à tarde, 90')
    const oldConfirm = button('confirmar')
    await say('Cancelar') // Typed, in any case.
    await say('Carla, outro bolo, amanhã à tarde, 90')
    const current = last().text
    const answered = sent.length

    await tap(oldConfirm)

    expect(sent.length).toBeGreaterThan(answered)
    expect(last().text).not.toBe(current)
    expect(await orders()).toEqual([])
    expect(llmRequests).toHaveLength(2)
  })

  it('does not count an answer sent before the question arrived', async () => {
    llm = [order()]
    const early = message({ text: 'confirmar' })
    tick()
    await say('Carla, bolo, amanhã à tarde, 90')

    await deliver(early)

    expect(await orders()).toEqual([])
  })

  it('holds a new request while a question is open, without sending it to the LLM', async () => {
    llm = [order()]
    const summary = await say('Carla, bolo, amanhã à tarde, 90')

    const reply = await say('João, bolo de cenoura, segunda de manhã')

    expect(llmRequests).toHaveLength(1)
    expect(reply.text).toContain('Antes, preciso terminar')
    expect(reply.text).toContain('Bolo + 100 docinhos')
    expect(reply.buttons.map(({ text }) => text)).toEqual(summary.buttons.map(({ text }) => text))
  })

  it('keeps one question per chat: an answer in one never touches the other', async () => {
    llm = [order(), order({ description: 'Torta de limão' })]
    await say('Carla, bolo, amanhã à tarde, 90', HER)
    await say('Carla, torta, amanhã à tarde, 90', DEV)

    await say('confirmar', HER)

    expect(await orders()).toMatchObject([{ description: 'Bolo + 100 docinhos' }])
    await tap(button('confirmar', DEV), DEV)
    expect(await orders()).toHaveLength(2)
  })

  it('forgets a question left unanswered for 24 hours', async () => {
    llm = [order()]
    await say('Carla, bolo, amanhã à tarde, 90')
    const oldConfirm = button('confirmar')
    tick(25 * 3600)

    await tap(oldConfirm)

    expect(await orders()).toEqual([])
    await say('Carla, bolo, amanhã à tarde, 90')
    expect(llmRequests).toHaveLength(2)
  })

  it('shows a new summary after "editar", and saves the changed order', async () => {
    llm = [order(), order({ duePeriod: 'evening' })]
    await say('Carla, bolo, amanhã à tarde, 90')
    await tap(button('editar'))
    await say('na verdade é à noite')

    expect(last().text).toContain('noite')
    expect(await orders()).toEqual([])
    await tap(button('confirmar'))
    expect(await orders()).toMatchObject([{ due_period: 'evening', amount_cents: 9000 }])
  })

  it('takes only the day from the answer about the day, never another order', async () => {
    const day = { kind: 'weekday', weekday: 'monday', extraWeeks: 0 } as const
    const nothingElse = { customerName: null, description: null, duePeriod: null }
    const payment = { kind: 'not_mentioned' } as const
    llm = [
      order({ dueDate: null }),
      order({ customerName: 'João', description: 'Bolo de cenoura', dueDate: day, payment }),
      order({ ...nothingElse, dueDate: day, payment }),
    ]
    await say('Carla, bolo + 100 docinhos, à tarde, 90')

    expect((await say('João, bolo de cenoura, segunda de manhã')).text).toContain('Carla')
    const summary = await say('segunda')

    expect(summary.text).toContain('Carla')
    expect(summary.text).toContain('seg, 01/02')
    expect(summary.text).toContain('R$ 90,00')
    expect(summary.text).not.toContain('João')
  })

  it('does not resend a question she has already moved on from', async () => {
    llm = [order(), order({ description: 'Torta de limão' })]
    const first = message({ text: 'Carla, bolo, amanhã à tarde, 90' })
    telegramDown = true
    await deliver(first)
    telegramDown = false
    await say('oi?')
    await say('cancelar')
    await say('Carla, torta de limão, amanhã à tarde, 90')
    const before = sent.length

    await deliver(first, 2)

    expect(sent).toHaveLength(before)
  })

  it('saves once and still answers when Telegram fails after the confirmation', async () => {
    llm = [order()]
    await say('Carla, bolo, amanhã à tarde, 90')
    const confirm = message({ tap: { id: 'tap-1', data: button('confirmar') } })
    const before = sent.length

    telegramDown = true
    await deliver(confirm)
    telegramDown = false
    await deliver(confirm, 2)

    expect(await orders()).toHaveLength(1)
    expect(sent.length).toBe(before + 1)
  })

  it('stops calling the LLM after 100 calls in the São Paulo day, and tells her', async () => {
    await env.DB.prepare(
      `insert into llm_usage (day, calls, input_tokens, output_tokens, created_at, updated_at)
       values ('2027-01-31', 100, 0, 0, ?1, ?1)`,
    )
      .bind('2027-01-31T12:00:00.000Z')
      .run()

    const reply = await say('Carla, bolo, amanhã à tarde, 90')

    expect(llmRequests).toEqual([])
    expect(reply.text).toMatch(/app/i)
    expect(await rows('select * from pending_actions')).toEqual([])
  })

  it('warns her when a message starts to fail and when it gives up, and no more', async () => {
    llm = [
      Response.json(
        { type: 'error', error: { type: 'api_error', message: 'fictional failure' } },
        { status: 500, headers: { 'retry-after-ms': '1' } },
      ),
    ]
    const failing = message({ text: 'Carla, bolo, amanhã à tarde, 90' })
    const warnings: number[] = []
    // The first try and 8 more.
    for (let attempts = 1; attempts <= 9; attempts++) {
      const before = sent.length
      await deliver(failing, attempts)
      if (sent.length > before) warnings.push(attempts)
    }

    expect(warnings).toEqual([1, 9])
    expect(sent[0]?.text).not.toBe(sent[1]?.text)
  })
})

describe('looking up the customer', () => {
  it('asks which one when several match, showing the end of each phone', async () => {
    await addCustomer(CARLA, 'Carla', '+5500900000001')
    await addCustomer(CARLA_SOUZA, 'Carla Souza', '+5500900000009')
    llm = [order()]

    const question = await say('Carla, bolo, amanhã à tarde, 90')
    const shown = [question.text, ...question.buttons.map(({ text }) => text)].join('\n')
    expect(shown).toContain('final 0001')
    expect(shown).toContain('final 0009')

    await say('2')
    await tap(button('confirmar'))

    expect(await orders()).toMatchObject([{ name: 'Carla Souza' }])
  })

  it('asks "outra pessoa" for a phone and a name that is not taken', async () => {
    await addCustomer(CARLA, 'Carla', '+5500900000001')
    await addCustomer(CARLA_SOUZA, 'Carla Souza', '+5500900000009')
    llm = [order()]
    await say('Carla, bolo, amanhã à tarde, 90')
    await tap(button('outra pessoa'))

    // The docs ask for both, in no particular order.
    for (let question = 0; question < 2; question++) {
      await say(/telefone|número/i.test(last().text) ? '(48) 99999-0003' : 'Carla Lima')
    }
    await tap(button('confirmar'))

    expect(await orders()).toMatchObject([{ name: 'Carla Lima', phone: '+5548999990003' }])
  })

  it('asks for the phone of a customer saved without one', async () => {
    await addCustomer(CARLA, 'Carla', null)
    llm = [order()]

    expect((await say('Carla, bolo, amanhã à tarde, 90')).text).toMatch(/telefone|número/i)
    await say('(48) 99999-0004')
    await tap(button('confirmar'))

    expect(await orders()).toMatchObject([{ name: 'Carla', phone: '+5548999990004' }])
    expect(await rows('select * from customers')).toHaveLength(1)
  })

  it('corrects the phone of a new customer after "editar"', async () => {
    const nothingElse = { customerName: null, description: null, dueDate: null, duePeriod: null }
    llm = [
      order({ customerPhone: '48 99999-0005' }),
      order({ ...nothingElse, customerPhone: '48 99999-0006', payment: { kind: 'not_mentioned' } }),
    ]
    await say('Carla, 48 99999-0005, bolo, amanhã à tarde, 90')
    await tap(button('editar'))
    expect((await say('o telefone é 48 99999-0006')).text).toContain('99999-0006')
    await tap(button('confirmar'))

    expect(await orders()).toMatchObject([{ phone: '+5548999990006', amount_cents: 9000 }])
  })
})
