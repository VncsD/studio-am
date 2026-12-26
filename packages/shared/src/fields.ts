import { z } from 'zod'

// Building blocks for the domain schemas. Limits are generous: they stop abuse and typos, not real use.

/** Far above any real order (R$ 100.000,00): catches extra zeros before they reach the cash book. */
export const MAX_AMOUNT_CENTS = 10_000_000

/** Integer cents above zero, like the CHECK in the database. */
export const amountCentsSchema = z.int().positive().max(MAX_AMOUNT_CENTS)

/** A real `YYYY-MM-DD` day: 2026-02-30 is rejected. */
export const calendarDateSchema = z.iso.date()

/** E.164, e.g. +5548999998888. Forms must clean what the user typed before validating. */
export const phoneSchema = z.string().regex(/^\+[1-9]\d{7,14}$/)

/** Required text: trims first, so spaces alone do not count. */
export const requiredText = (maxLength: number) => z.string().trim().min(1).max(maxLength)

/** Customer names are unique, so stray spaces and different Unicode forms of "é" are evened out. */
export const customerNameSchema = z
  .string()
  .overwrite((name) => name.normalize('NFC').replace(/\s+/g, ' ').trim())
  .min(1)
  .max(100)
