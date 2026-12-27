import { z } from 'zod'
import type { Reply } from '../lib/telegram'

/** An answer she can tap or type. */
const optionSchema = z.object({
  key: z.string(),
  /** Emoji or number before the text: "✅", "1.". */
  mark: z.string().optional(),
  text: z.string(),
})

export const questionSchema = z.object({ text: z.string(), options: z.array(optionSchema) })

export type Option = z.infer<typeof optionSchema>
export type Question = z.infer<typeof questionSchema>

/** Ignores case, accents, spaces around it and a final period. Emojis may have an invisible suffix. */
export const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\p{M}\u200d]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!]$/, '')
    .toLowerCase()

/** "carla" finds "Carla" and "Carla Souza". Accents do not count here: she types on a phone. */
export const matchesName = (name: string, typed: string): boolean =>
  `${fold(name)} `.startsWith(`${fold(typed)} `)

const label = ({ mark, text }: Option) => (mark ? `${mark} ${text}` : text)

/** The option she typed: its text, its emoji (or number), or both. The LLM has no say in this. */
export const matchOption = (options: Option[], typed: string): string | undefined =>
  options.find((option) =>
    [option.text, option.mark, label(option)].some((form) => form && fold(form) === fold(typed)),
  )?.key

const SEPARATOR = ':'

export function toReply(question: Question, questionId: string, before?: string): Reply {
  const buttons = question.options.map((option) => ({
    label: label(option),
    data: [questionId, option.key].join(SEPARATOR),
  }))
  const text = before ? `${before}\n\n${question.text}` : question.text
  return { text, questionId, buttons: buttons.length > 0 ? buttons : undefined }
}

/** Which question a button belongs to, and the option it stands for. */
export function readButton(data: string): { questionId: string; key: string } {
  const [questionId = '', key = ''] = data.split(SEPARATOR)
  return { questionId, key }
}
