/**
 * Reads a phone typed in Brazil ("(48) 99999-8888", with or without 55) as E.164. Other countries
 * need the "+". Anything else is undefined, e.g. a number without the area code.
 */
export function parsePhone(text: string): string | undefined {
  if (!/^\+?[\d\s().-]+$/.test(text.trim())) return undefined
  const digits = text.replace(/\D/g, '')
  if (text.trim().startsWith('+') && !digits.startsWith('55')) {
    return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : undefined
  }
  // Area code, then a mobile (9 digits, starting with 9) or a landline (8 digits).
  const national = /^(?:55)?([1-9]{2}(?:9\d{8}|[2-8]\d{7}))$/.exec(digits)?.[1]
  return national && `+55${national}`
}

/** "+5548999998888" as "(48) 99999-8888". Foreign numbers stay as they are. */
export const formatPhone = (phone: string): string =>
  phone.replace(/^\+55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')
