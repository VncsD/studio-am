// Closing, paying, cancelling and chasing orders by message, end to end through the queue
// (docs/04-bot.md, "Close an order with an amount" to "Who owes me").
import { env } from 'cloudflare:workers'
import type { InterpretedMessage } from '@studio-am/shared'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  addCustomer,
  button,
  CARLA,
  deliver,
  last,
  message,
  mock,
  rows,
  say,
  setupBot,
  tap,
} from '../../test/bot'
import { createDb } from '../db/client'
import { changeOrder, createOrder } from '../db/orders'
import { deliver as deliverOrder, registerPayment } from '../domain/orders'

const JOAO = '01BX5ZZKBKACTAV9WEVGEMMVR3'
const JULIA = '01BX5ZZKBKACTAV9WEVGEMMVR4'
// Today in São Paulo is Sunday, 2027-01-31 (already February in UTC).
const TODAY = '2027-01-31'
const YESTERDAY = '2027-01-30' // Saturday

const paidOn = '2027-01-20'
const saveOrder = async ({
  customerId = CARLA,
  description = 'Bolo + 100 docinhos',
  dueDate = YESTERDAY,
  deposit = 9000 as number | null,
} = {}) =>
  createOrder(
    createDb(env.DB),
    {
      customer: { id: customerId },
      description,
      dueDate,
      duePeriod: 'afternoon',
      ...(deposit && { deposit: { amountCents: deposit, paidOn } }),
    },
    'app',
  )
const markDelivered = (id: string) =>
  changeOrder(createDb(env.DB), id, 'app', (order) => deliverOrder(order, new Date()))

const about = (
  intent: InterpretedMessage['intent'],
  changes: Partial<InterpretedMessage> = {},
): InterpretedMessage => ({
  intent,
  customerName: 'Carla',
  customerPhone: null,
  description: null,
  dueDate: null,
  duePeriod: null,
  range: null,
  payment: { kind: 'not_mentioned' },
  ...changes,
})
const paid = (amount: string) => ({ payment: { kind: 'paid', amount } }) as const

/** Everything the bot may change about one order. */
const state = async (id: string) => ({
  status: (await rows(`select status from orders where id = '${id}'`))[0]?.status,
  payments: await rows(
    `select amount_cents, kind, source from order_payments where order_id = '${id}' order by id`,
  ),
  ledger: await rows(
    `select type, kind, category, amount_cents, occurred_on from ledger_entries
     where order_id = '${id}'`,
  ),
})
const deposit = { amount_cents: 9000, kind: 'deposit', source: 'app' }
const sale = (amount_cents: number) => ({
  type: 'income',
  kind: 'sale',
  category: 'sale',
  amount_cents,
  occurred_on: TODAY,
})
const untouched = { status: 'open', payments: [deposit], ledger: [] }

setupBot()
beforeEach(async () => {
  await addCustomer(CARLA, 'Carla', '+5500900000001')
  await addCustomer(JOAO, 'João', '+5500900000002')
  await addCustomer(JULIA, 'Júlia', '+5500900000003')
})

describe('closing with an amount', () => {
  beforeEach(() => {
    mock.llm = [about('complete_order', paid('90'))]
  })

  it('books one sale with the total, dated in São Paulo, only after "sim, finalizar"', async () => {
    const id = await saveOrder()

    const summary = await say('Entregue pedido da Carla, 90 reais')

    expect(summary.text).toContain('Já registrado: R$ 90,00')
    expect(summary.text).toContain('Recebido agora: R$ 90,00')
    expect(summary.text).toContain('Soma: R$ 180,00')
    expect(summary.text).toContain('Ficou tudo pago?')
    expect(await state(id)).toEqual(untouched)

    await tap(button('sim, finalizar'))

    expect(await state(id)).toEqual({
      status: 'completed',
      payments: [deposit, { amount_cents: 9000, kind: 'final', source: 'bot' }],
      ledger: [sale(18000)],
    })
    expect(await rows(`select paid_on from order_payments where source = 'bot'`)).toEqual([
      { paid_on: TODAY },
    ])
  })

  it('"ainda falta" records the payment and leaves the order to collect, with no sale', async () => {
    const id = await saveOrder()
    await say('Entregue pedido da Carla, 90 reais')

    await tap(button('ainda falta'))

    expect(await state(id)).toMatchObject({
      status: 'delivered',
      payments: [deposit, { amount_cents: 9000 }],
      ledger: [],
    })
  })

  it('"editar" changes the amount received', async () => {
    const id = await saveOrder()
    mock.llm = [about('complete_order', paid('90')), about('complete_order', paid('100'))]
    await say('Entregue pedido da Carla, 90 reais')
    await tap(button('editar'))

    expect((await say('100')).text).toContain('Soma: R$ 190,00')
    expect(await state(id)).toEqual(untouched)
    await tap(button('sim, finalizar'))

    expect((await state(id)).ledger).toEqual([sale(19000)])
  })

  it('saves nothing when the app changed the order meanwhile, and asks again', async () => {
    const id = await saveOrder()
    await say('Entregue pedido da Carla, 90 reais')
    await changeOrder(createDb(env.DB), id, 'app', (order) =>
      registerPayment(order, { amountCents: 3000, paidOn: TODAY }),
    )

    const again = await tap(button('sim, finalizar'))

    expect(await state(id)).toMatchObject({ status: 'open', ledger: [] })
    expect((await state(id)).payments).toHaveLength(2)
    expect(again.text).toContain('Já registrado: R$ 120,00')
    expect(again.text).toContain('Soma: R$ 210,00')

    await tap(button('sim, finalizar'))

    expect((await state(id)).ledger).toEqual([sale(21000)])
  })

  it('pays and sells only once when Telegram fails after the confirmation', async () => {
    const id = await saveOrder()
    await say('Entregue pedido da Carla, 90 reais')
    const confirm = message({ tap: { id: 'tap-1', data: button('sim, finalizar') } })
    const before = mock.sent.length

    mock.telegramDown = true
    await deliver(confirm)
    mock.telegramDown = false
    await deliver(confirm, 2)

    expect((await state(id)).payments).toHaveLength(2)
    expect((await state(id)).ledger).toEqual([sale(18000)])
    expect(mock.sent).toHaveLength(before + 1)
  })
})

describe('closing without an amount', () => {
  beforeEach(() => {
    mock.llm = [about('complete_order')]
  })

  it('"sim" takes the amount she types, then asks whether all was paid', async () => {
    const id = await saveOrder()
    expect((await say('Entregue pedido da Carla')).text).toContain('Recebeu mais algum valor?')
    await tap(button('sim'))

    const summary = await say('90,50')

    expect(summary.text).toContain('Soma: R$ 180,50')
    expect(await state(id)).toEqual(untouched)
    await tap(button('sim, finalizar'))
    expect((await state(id)).ledger).toEqual([sale(18050)])
  })

  it.each([
    ['já estava pago', 'completed', [sale(9000)]],
    ['vai pagar depois', 'delivered', []],
  ])('"%s" adds no payment and leaves the order %s', async (answer, status, ledger) => {
    const id = await saveOrder()
    await say('Entregue pedido da Carla')

    await tap(button(answer))

    expect(await state(id)).toEqual({ status, payments: [deposit], ledger })
  })

  it('"já estava pago" with nothing registered asks how much', async () => {
    const id = await saveOrder({ deposit: null })
    await say('Entregue pedido da Carla')

    await tap(button('já estava pago'))

    expect(await state(id)).toEqual({ status: 'open', payments: [], ledger: [] })
    await say('180')
    // The docs do not say whether the "Ficou tudo pago?" summary comes before completing.
    if (last().buttons.some(({ text }) => text.includes('finalizar'))) {
      await tap(button('sim, finalizar'))
    }
    expect(await state(id)).toMatchObject({
      status: 'completed',
      payments: [{ amount_cents: 18000 }],
      ledger: [sale(18000)],
    })
  })
})

describe('registering a payment', () => {
  beforeEach(() => {
    mock.llm = [about('register_payment', paid('90'))]
  })

  it('keeps an open order open, with a partial payment and no sale', async () => {
    const id = await saveOrder()
    const summary = await say('Carla pagou os 90')

    expect(summary.text).toContain('R$ 180,00')
    expect(summary.text).not.toContain('Ficou tudo pago?')
    expect(await state(id)).toEqual(untouched)
    await tap(button('confirmar'))

    expect(await state(id)).toEqual({
      status: 'open',
      payments: [deposit, { amount_cents: 9000, kind: 'partial', source: 'bot' }],
      ledger: [],
    })
  })

  it('completes a delivered order when she says all was paid', async () => {
    const id = await saveOrder()
    await markDelivered(id)

    expect((await say('Carla pagou os 90 que faltavam')).text).toContain('Ficou tudo pago?')
    await tap(button('sim'))

    expect(await state(id)).toMatchObject({
      status: 'completed',
      payments: [deposit, { amount_cents: 9000 }],
      ledger: [sale(18000)],
    })
  })
})

describe('cancelling', () => {
  beforeEach(() => {
    mock.llm = [about('cancel_order')]
  })

  it('keeps the deposit as history and never touches the cash book', async () => {
    const id = await saveOrder()
    const question = await say('cancela o bolo da Carla')

    expect(question.text).toContain('Cancelar pedido?')
    expect(question.text).toContain('R$ 90,00')
    expect(await state(id)).toEqual(untouched)
    await tap(button('sim, cancelar'))

    expect(await state(id)).toEqual({ status: 'cancelled', payments: [deposit], ledger: [] })
  })

  it('takes a typed "cancelar" as no answer, and "não" changes nothing', async () => {
    const id = await saveOrder()
    await say('cancela o bolo da Carla')

    const repeated = await say('cancelar')

    expect(repeated.buttons.map(({ text }) => text).join()).toContain('sim, cancelar')
    expect(await state(id)).toEqual(untouched)
    await tap(button('não'))
    expect(await state(id)).toEqual(untouched)
    // The question is over: the next request is read again.
    await say('cancela o bolo da Carla')
    expect(mock.llmRequests).toHaveLength(2)
  })

  it('refuses a delivered order with money on it', async () => {
    const id = await saveOrder()
    await markDelivered(id)

    const reply = await say('cancela o bolo da Carla')

    expect(reply.buttons.map(({ text }) => text).join()).not.toContain('sim, cancelar')
    expect(await state(id)).toEqual({ status: 'delivered', payments: [deposit], ledger: [] })
  })
})

describe('finding the order', () => {
  it('asks which one when several match, and acts only on the chosen one', async () => {
    const cake = await saveOrder()
    const pie = await saveOrder({ description: 'Torta de limão', dueDate: '2027-02-06' })
    mock.llm = [about('cancel_order')]

    const question = await say('cancela o pedido da Carla')

    const shown = [question.text, ...question.buttons.map(({ text }) => text)].join('\n')
    expect(shown).toContain('Bolo + 100 docinhos')
    expect(shown).toContain('Torta de limão')
    await say('2') // Listed by date, as numbered in the docs.
    await tap(button('sim, cancelar'))

    expect((await state(pie)).status).toBe('cancelled')
    expect(await state(cake)).toEqual(untouched)
  })

  it.each([
    // "Sábado" said on a Sunday is also the day that has just gone.
    ['the day', { dueDate: { kind: 'weekday', weekday: 'saturday', extraWeeks: 0 } } as const],
    ['the description', { description: 'bolo' }],
  ])('narrows it down by %s, ignoring accents in the name', async (_, detail) => {
    const cake = await saveOrder({ customerId: JULIA })
    const pie = await saveOrder({
      customerId: JULIA,
      description: 'Torta de limão',
      dueDate: '2027-02-02',
    })
    mock.llm = [about('cancel_order', { customerName: 'julia', ...detail })]

    await say('cancela o bolo da julia')
    await tap(button('sim, cancelar'))

    expect((await state(cake)).status).toBe('cancelled')
    expect((await state(pie)).status).toBe('open')
  })

  it('asks when the day and the description point to different orders', async () => {
    const cake = await saveOrder({ dueDate: '2027-02-02' })
    const pie = await saveOrder({ description: 'Torta de limão' })
    const saturday = { kind: 'weekday', weekday: 'saturday', extraWeeks: 0 } as const
    mock.llm = [about('cancel_order', { description: 'bolo', dueDate: saturday })]

    const question = await say('cancela o bolo da Carla de sábado')
    expect(question.buttons).toHaveLength(3)
    // It could mean "yes, cancel it", so it closes nothing here either.
    expect((await say('cancelar')).buttons).toHaveLength(3)
    await tap(button('desistir'))

    expect(await state(cake)).toEqual(untouched)
    expect(await state(pie)).toEqual(untouched)
  })
})

describe('who owes me', () => {
  it('lists only delivered orders, with phone and amount, and leaves no question open', async () => {
    await markDelivered(await saveOrder())
    await markDelivered(
      await saveOrder({ customerId: JOAO, description: 'Bolo de cenoura', deposit: null }),
    )
    await saveOrder({ customerId: JULIA, description: 'Torta de limão' })
    mock.llm = [about('query_receivables', { customerName: null })]

    const { text, buttons } = await say('quem tá me devendo?')

    expect(text).toContain('A cobrar (2)')
    expect(text).toMatch(/Carla.*90000-0001.*Bolo \+ 100 docinhos.*R\$ 90,00/)
    expect(text).toMatch(/João.*90000-0002.*Bolo de cenoura.*nenhum valor registrado/)
    expect(text).not.toContain('Torta de limão')
    expect(buttons).toEqual([])
    expect(await rows(`select id from pending_actions where status = 'pending'`)).toEqual([])
  })
})
