// "Quais pedidos tenho em aberto?" (docs/04-bot.md, "Open orders").
import { env } from 'cloudflare:workers'
import type { InterpretedMessage } from '@studio-am/shared'
import { beforeEach, expect, it } from 'vitest'
import { addCustomer, CARLA, mock, rows, say, setupBot } from '../../test/bot'
import { createDb } from '../db/client'
import { changeOrder, createOrder } from '../db/orders'
import { deliver } from '../domain/orders'

const JOAO = '01BX5ZZKBKACTAV9WEVGEMMVR3'

setupBot()

const save = (id: string, description: string, dueDate: string, deposit?: number) =>
  createOrder(
    createDb(env.DB),
    {
      customer: { id },
      description,
      dueDate,
      duePeriod: 'afternoon',
      ...(deposit && { deposit: { amountCents: deposit, paidOn: '2027-01-20' } }),
    },
    'app',
  )

const asks = (changes: Partial<InterpretedMessage> = {}): InterpretedMessage => ({
  intent: 'query_agenda',
  customerName: null,
  customerPhone: null,
  description: null,
  dueDate: null,
  duePeriod: null,
  range: null,
  payment: { kind: 'not_mentioned' },
  ...changes,
})

// Today in São Paulo is Sunday, 2027-01-31.
beforeEach(async () => {
  await addCustomer(CARLA, 'Carla', '+5500900000001')
  await addCustomer(JOAO, 'João', '+5500900000002')
  await save(JOAO, 'Torta', '2027-02-06')
  await save(CARLA, 'Bolo', '2027-01-30', 9000)
  await save(CARLA, 'Pudim', '2027-02-20')
  const delivered = await save(CARLA, 'Já entregue', '2027-01-31')
  await changeOrder(createDb(env.DB), delivered, 'app', (order) => deliver(order, new Date()))
})

it('lists every open order by date, late ones first and marked, and asks nothing', async () => {
  mock.llm = [asks()]

  const reply = await say('quais pedidos tenho em aberto?')

  expect(reply.text.split('\n')).toEqual([
    '📋 Pedidos em aberto (3)',
    '• ⚠️ atrasado · sáb, 30/01 · tarde · Carla · Bolo · pago R$ 90,00',
    '• sáb, 06/02 · tarde · João · Torta · nenhum valor pago',
    '• sáb, 20/02 · tarde · Carla · Pudim · nenhum valor pago',
  ])
  expect(reply.buttons).toEqual([])
  expect(await rows('select * from pending_actions')).toEqual([])
})

it.each([
  ['a period', { range: 'this_week' }, ['Torta']],
  ['a day', { dueDate: { kind: 'calendar', day: 20, month: null, year: null } }, ['Pudim']],
  ['a customer', { customerName: 'joao' }, ['Torta']],
  ['a day with nothing', { dueDate: { kind: 'days_from_today', days: 1 } }, []],
] as const)('shows only the orders of %s', async (_, changes, expected) => {
  mock.llm = [asks(changes)]

  const { text } = await say('o que tenho?')

  expect(['Bolo', 'Torta', 'Pudim'].filter((name) => text.includes(name))).toEqual(expected)
})
