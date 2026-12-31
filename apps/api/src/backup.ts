import { saoPauloDate } from '@studio-am/shared'
import { addDays } from './domain/due-date'

/** Must be the same text as in wrangler.toml: it tells this cron from the daily summary. */
export const BACKUP_CRON = '30 6 * * *'

const KEEP_DAYS = 90

/**
 * A copy bigger than this is not saved. 90 of them would be 1.8 GB, far from the 10 GB that are
 * free. Only after 30 days in a row without a backup can a few older ones stay behind. In 2026 a copy has less than 0.2 MB.
 */
const MAX_BYTES = 20 * 1024 * 1024

export const backupKey = (day: string) => `daily/${day}.sql`

/**
 * Saves one copy of the whole database per São Paulo day, and deletes the ones over 90 days old.
 * Each run makes at most one read (`head`), one write (`put`) and one `delete` (which is free) in
 * R2, and does not try again by itself: a failed day is covered by the 7 days of D1 Time Travel and
 * by the copy of the next day.
 */
export async function saveBackup(controller: ScheduledController, env: Env): Promise<void> {
  const day = saoPauloDate(new Date(controller.scheduledTime))
  const key = backupKey(day)
  if (await env.BACKUPS.head(key)) return

  const file = new TextEncoder().encode((await dumpDatabase(env.DB)).join('\n'))
  if (file.byteLength > MAX_BYTES) {
    throw new Error(`Backup not saved: ${file.byteLength} bytes is over the limit`)
  }
  await env.BACKUPS.put(key, file, { httpMetadata: { contentType: 'application/sql' } })

  // Only after a new copy is safe: if backups stop working, the last ones stay. It covers a month,
  // in case some days failed. Deleting a key that does not exist is not an error.
  const old = Array.from({ length: 30 }, (_, index) => addDays(day, -KEEP_DAYS - index))
    .filter((oldDay) => oldDay !== undefined)
    .map(backupKey)
  await env.BACKUPS.delete(old)
}

const quoteName = (name: string) => `"${name.replaceAll('"', '""')}"`

/**
 * The SQL statements that build the same database from nothing: tables, rows, and then indexes and
 * triggers. It reads the list of tables from the database itself, so a new one is never forgotten.
 */
export async function dumpDatabase(d1: D1Database): Promise<string[]> {
  // SQLite and Cloudflare keep tables of their own, which cannot be created by hand.
  const { results: schema } = await d1
    .prepare(
      `SELECT type, name, sql FROM sqlite_master
       WHERE sql IS NOT NULL AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*'
       ORDER BY type, name`,
    )
    .all<{ type: string; name: string; sql: string }>()
  const tables = schema.filter(({ type }) => type === 'table')
  if (tables.length === 0) throw new Error('Backup not saved: the database has no tables')

  const columns = await d1.batch<{ name: string }>(
    tables.map(({ name }) => d1.prepare('SELECT name FROM pragma_table_info(?)').bind(name)),
  )
  // One batch is one transaction, so an order saved meanwhile is either all in the copy or not at all.
  const rows = await d1.batch<{ line: string }>(
    tables.map(({ name }, index) => {
      const names = (columns[index]?.results ?? []).map((column) => quoteName(column.name))
      const insert = `INSERT INTO ${quoteName(name)} (${names.join(', ')}) VALUES (`
      // quote() is SQLite's own: it writes any value as SQL, quotes and NULL included.
      const values = names.map((column) => `quote(${column})`).join(` || ', ' || `)
      return d1
        .prepare(`SELECT ? || ${values} || ');' AS line FROM ${quoteName(name)} ORDER BY rowid`)
        .bind(insert)
    }),
  )

  const create = (types: string[]) =>
    schema.filter(({ type }) => types.includes(type)).map(({ sql }) => `${sql};`)
  return [
    // Rows may point to others that come later.
    'PRAGMA defer_foreign_keys = ON;',
    ...create(['table']),
    ...rows.flatMap(({ results }) => results.map(({ line }) => line)),
    // Last: the triggers of the cash book check every row that comes in.
    ...create(['index', 'trigger', 'view']),
  ]
}
