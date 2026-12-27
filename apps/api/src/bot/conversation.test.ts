// Logging an order by message, end to end through the queue (docs/04-bot.md, "Answering the bot"
// and "Create an order"). Telegram and Claude are always mocked; D1 is real and local.
import { env } from 'cloudflare:workers'
import type { InterpretedMessage } from '@studio-am/shared'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  addCustomer,
  button,
  CARLA,
  CARLA_SOUZA,
  DEV,
  deliver,
  HER,
  last,
  message,
  mock,
  rows,
  say,
  setupBot,
  tap,
  tick,
} from '../../test/bot'

const order = (changes: Partial<InterpretedMessage> = {}): InterpretedMessage => ({
  intent: 'create_order',
  customerName: 'Carla',
  customerPhone: null,
  description: 'Bolo + 100 docinhos',
  dueDate: { kind: 'days_from_today', days: 1 },
  duePeriod: 'afternoon',
  range: null,
  payment: { kind: 'paid', amount: '90' },
  ...changes,
})

const orders = () =>
  rows(`select c.name, c.phone, o.description, o.due_date, o.due_period, o.status, o.source,
          p.amount_cents, p.kind
        from orders o join customers c on c.id = o.customer_id
        left join order_payments p on p.order_id = o.id order by o.id`)
setupBot()

describe('with a customer on record', () => {
  beforeEach(async () => {
    await addCustomer(CARLA, 'Carla', '+5500900000001')
  })

  it('saves only on confirm: the order, the deposit in cents and nothing in the cash book', async () => {
    mock.llm = [order()]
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
    expect(mock.llmRequests).toHaveLength(1)
    expect(mock.llmRequests[0]).toMatchObject({
      model: expect.stringContaining('haiku'),
      max_tokens: expect.any(Number),
    })
    expect(await rows('select day, calls, input_tokens, output_tokens from llm_usage')).toEqual([
      { day: '2027-01-31', calls: 1, input_tokens: 700, output_tokens: 80 },
    ])
  })

  it('asks for the period and the payment, and takes only an option as the answer', async () => {
    mock.llm = [order({ duePeriod: null, payment: { kind: 'not_mentioned' } })]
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
    mock.llm = [order({ payment: { kind: 'not_mentioned' } })]
    await say('Carla, bolo, amanhã à tarde')
    await tap(button('sim'))
    await say('1.250,50')
    await say('confirmar')

    expect(await orders()).toMatchObject([{ amount_cents: 125050, kind: 'deposit' }])
  })

  it('changes nothing on a button of an old question, and says so', async () => {
    mock.llm = [order()]
    await say('Carla, bolo, amanhã à tarde, 90')
    const oldConfirm = button('confirmar')
    await say('Cancelar') // Typed, in any case.
    await say('Carla, outro bolo, amanhã à tarde, 90')
    const current = last().text
    const answered = mock.sent.length

    await tap(oldConfirm)

    expect(mock.sent.length).toBeGreaterThan(answered)
    expect(last().text).not.toBe(current)
    expect(await orders()).toEqual([])
    expect(mock.llmRequests).toHaveLength(2)
  })

  it('does not count an answer sent before the question arrived', async () => {
    mock.llm = [order()]
    const early = message({ text: 'confirmar' })
    tick()
    await say('Carla, bolo, amanhã à tarde, 90')

    await deliver(early)

    expect(await orders()).toEqual([])
  })

  it('holds a new request while a question is open, without sending it to the LLM', async () => {
    mock.llm = [order()]
    const summary = await say('Carla, bolo, amanhã à tarde, 90')

    const reply = await say('João, bolo de cenoura, segunda de manhã')

    expect(mock.llmRequests).toHaveLength(1)
    expect(reply.text).toContain('Antes, preciso terminar')
    expect(reply.text).toContain('Bolo + 100 docinhos')
    expect(reply.buttons.map(({ text }) => text)).toEqual(summary.buttons.map(({ text }) => text))
  })

  it('keeps one question per chat: an answer in one never touches the other', async () => {
    mock.llm = [order(), order({ description: 'Torta de limão' })]
    await say('Carla, bolo, amanhã à tarde, 90', HER)
    await say('Carla, torta, amanhã à tarde, 90', DEV)

    await say('confirmar', HER)

    expect(await orders()).toMatchObject([{ description: 'Bolo + 100 docinhos' }])
    await tap(button('confirmar', DEV), DEV)
    expect(await orders()).toHaveLength(2)
  })

  it('forgets a question left unanswered for 24 hours', async () => {
    mock.llm = [order()]
    await say('Carla, bolo, amanhã à tarde, 90')
    const oldConfirm = button('confirmar')
    tick(25 * 3600)

    await tap(oldConfirm)

    expect(await orders()).toEqual([])
    await say('Carla, bolo, amanhã à tarde, 90')
    expect(mock.llmRequests).toHaveLength(2)
  })

  it('shows a new summary after "editar", and saves the changed order', async () => {
    mock.llm = [order(), order({ duePeriod: 'evening' })]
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
    mock.llm = [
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
    mock.llm = [order(), order({ description: 'Torta de limão' })]
    const first = message({ text: 'Carla, bolo, amanhã à tarde, 90' })
    mock.telegramDown = true
    await deliver(first)
    mock.telegramDown = false
    await say('oi?')
    await say('cancelar')
    await say('Carla, torta de limão, amanhã à tarde, 90')
    const before = mock.sent.length

    await deliver(first, 2)

    expect(mock.sent).toHaveLength(before)
  })

  it('saves once and still answers when Telegram fails after the confirmation', async () => {
    mock.llm = [order()]
    await say('Carla, bolo, amanhã à tarde, 90')
    const confirm = message({ tap: { id: 'tap-1', data: button('confirmar') } })
    const before = mock.sent.length

    mock.telegramDown = true
    await deliver(confirm)
    mock.telegramDown = false
    await deliver(confirm, 2)

    expect(await orders()).toHaveLength(1)
    expect(mock.sent.length).toBe(before + 1)
  })

  it('stops calling the LLM after 100 calls in the São Paulo day, and tells her', async () => {
    await env.DB.prepare(
      `insert into llm_usage (day, calls, input_tokens, output_tokens, created_at, updated_at)
       values ('2027-01-31', 100, 0, 0, ?1, ?1)`,
    )
      .bind('2027-01-31T12:00:00.000Z')
      .run()

    const reply = await say('Carla, bolo, amanhã à tarde, 90')

    expect(mock.llmRequests).toEqual([])
    expect(reply.text).toMatch(/app/i)
    expect(await rows('select * from pending_actions')).toEqual([])
  })

  it('warns her when a message starts to fail and when it gives up, and no more', async () => {
    mock.llm = [
      Response.json(
        { type: 'error', error: { type: 'api_error', message: 'fictional failure' } },
        { status: 500, headers: { 'retry-after-ms': '1' } },
      ),
    ]
    const failing = message({ text: 'Carla, bolo, amanhã à tarde, 90' })
    const warnings: number[] = []
    // The first try and 8 more.
    for (let attempts = 1; attempts <= 9; attempts++) {
      const before = mock.sent.length
      await deliver(failing, attempts)
      if (mock.sent.length > before) warnings.push(attempts)
    }

    expect(warnings).toEqual([1, 9])
    expect(mock.sent[0]?.text).not.toBe(mock.sent[1]?.text)
  })
})

describe('looking up the customer', () => {
  it('asks which one when several match, showing the end of each phone', async () => {
    await addCustomer(CARLA, 'Carla', '+5500900000001')
    await addCustomer(CARLA_SOUZA, 'Carla Souza', '+5500900000009')
    mock.llm = [order()]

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
    mock.llm = [order()]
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
    mock.llm = [order()]

    expect((await say('Carla, bolo, amanhã à tarde, 90')).text).toMatch(/telefone|número/i)
    await say('(48) 99999-0004')
    await tap(button('confirmar'))

    expect(await orders()).toMatchObject([{ name: 'Carla', phone: '+5548999990004' }])
    expect(await rows('select * from customers')).toHaveLength(1)
  })

  it('corrects the phone of a new customer after "editar"', async () => {
    const nothingElse = { customerName: null, description: null, dueDate: null, duePeriod: null }
    mock.llm = [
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
