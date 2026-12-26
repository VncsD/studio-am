/**
 * Reads a phone typed or pasted in Brazil ("(48) 99999-8888", "+55 48 99999-8888") as E.164. Other
 * countries need the "+". Anything else is undefined, e.g. a number without the area code.
 */
export function parsePhone(input: string): string | undefined {
  // A number copied from a contact or a chat may bring invisible characters and other kinds of dash.
  const text = input
    .replace(/\p{Cf}/gu, '')
    .replace(/\p{Pd}/gu, '-')
    .trim()
  if (!/^\+?[\d\s().-]+$/.test(text)) return undefined
  const digits = text.replace(/\D/g, '')
  if (text.startsWith('+') && !digits.startsWith('55')) {
    return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : undefined
  }
  // Area code, then a mobile (9 digits, starting with 9) or 8 digits.
  const [, area, number] = /^(?:55)?([1-9]{2})(9\d{8}|[2-9]\d{7})$/.exec(digits) ?? []
  if (!area || !number) return undefined
  // Landlines start with 2 to 5. The others are mobiles from before the extra 9, which is how
  // WhatsApp still shows many of them.
  const isOldMobile = number.length === 8 && number >= '6'
  return `+55${area}${isOldMobile ? '9' : ''}${number}`
}

/** "+5548999998888" as "(48) 99999-8888". Foreign numbers stay as they are. */
export const formatPhone = (phone: string): string =>
  phone.replace(/^\+55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')
