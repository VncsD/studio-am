// The daily copy, from the cron to R2, and back into an empty database.
import { applyD1Migrations, reset } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { beforeEach, expect, it, vi } from 'vitest'
import wranglerToml from '../wrangler.toml?raw'
import { BACKUP_CRON, backupKey, dumpDatabase, saveBackup } from './backup'
import { createDb } from './db/client'
import { changeOrder, createOrder } from './db/orders'
import { complete, correctPayments } from './domain/orders'

const db = createDb(env.DB)
const at = (iso: string) => ({ scheduledTime: Date.parse(iso) }) as ScheduledController
const MORNING = at('2027-01-31T06:30:00Z')

beforeEach(async () => {
  await reset()
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
})

/** Read without the code of the backup, which could forget the same thing on both sides. */
const everyRow = async () => {
  const tables = ['customers', 'orders', 'order_payments', 'ledger_entries', 'd1_migrations']
  const results = await env.DB.batch(tables.map((t) => env.DB.prepare(`SELECT * FROM ${t}`)))
  return results.map((result) => result.results)
}

const saveOrder = () =>
  createOrder(
    db,
    {
      customer: { name: "Cliente d'Água", phone: '+5500900000301' },
      description: 'Bolo "fictício";\ncom 2 andares; -- 🎂',
      dueDate: '2027-01-30',
      duePeriod: 'morning',
      deposit: { amountCents: 18000, paidOn: '2027-01-20' },
    },
    'app',
  )

it('restores the same data and rules into an empty database', async () => {
  const id = await saveOrder()
  await changeOrder(db, id, 'app', (order) => complete(order, new Date('2027-01-30T15:00:00Z')))
  // A correction leaves a sale, its reversal and a new sale in the cash book.
  await changeOrder(db, id, 'app', (order) =>
    correctPayments(
      order,
      order.payments.map((payment) => ({
        id: payment.id,
        amountCents: 17000,
        paidOn: payment.paidOn,
      })),
    ),
  )
  const rows = await everyRow()
  const original = await dumpDatabase(env.DB)
  expect(original.filter((line) => line.startsWith('INSERT INTO "ledger_entries"'))).toHaveLength(3)

  await reset()
  await env.DB.batch(original.map((statement) => env.DB.prepare(statement)))

  expect(await everyRow()).toEqual(rows)
  expect(await dumpDatabase(env.DB)).toEqual(original)
  await expect(env.DB.prepare('DELETE FROM ledger_entries').run()).rejects.toThrow('append-only')
  // The migrations already applied came along, so none of them runs again.
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
})

it('writes once a day, even when the cron runs again', async () => {
  await saveOrder()
  const head = vi.fn((key: string) => env.BACKUPS.head(key))
  const put = vi.fn((key: string, file: Uint8Array) => env.BACKUPS.put(key, file))
  const counted = { ...env, BACKUPS: { head, put, delete: vi.fn() } } as unknown as Env

  await saveBackup(MORNING, counted)
  expect([head.mock.calls.length, put.mock.calls.length]).toEqual([1, 1])

  await saveBackup(MORNING, counted)
  expect([head.mock.calls.length, put.mock.calls.length]).toEqual([2, 1])

  const saved = await env.BACKUPS.get(backupKey('2027-01-31'))
  expect(await saved?.text()).toContain("'Cliente d''Água'")
})

it('deletes a copy after 90 days, once a new one is saved', async () => {
  await env.BACKUPS.put(backupKey('2026-11-02'), '90 days old')
  await env.BACKUPS.put(backupKey('2026-11-03'), '89 days old')

  await saveBackup(MORNING, env)

  const { objects } = await env.BACKUPS.list()
  expect(objects.map(({ key }) => key)).toEqual([backupKey('2026-11-03'), backupKey('2027-01-31')])
})

it('is on the production schedule', () => {
  expect(wranglerToml).toContain(`"${BACKUP_CRON}"]`)
})

it('neither tries again nor deletes old copies when R2 fails', async () => {
  const remove = vi.fn()
  const put = vi.fn().mockRejectedValue(new Error('R2 is down'))
  const failing = {
    ...env,
    BACKUPS: { head: async () => null, put, delete: remove },
  } as unknown as Env

  await expect(saveBackup(MORNING, failing)).rejects.toThrow('R2 is down')
  expect(put).toHaveBeenCalledTimes(1)
  expect(remove).not.toHaveBeenCalled()
})
