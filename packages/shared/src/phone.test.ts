import { describe, expect, it } from 'vitest'
import { formatPhone, parsePhone } from './phone'

describe('parsePhone', () => {
  it.each([
    ['(48) 99999-8888', '+5548999998888'],
    ['55 48 3333-4444', '+554833334444'],
    // 55 is also an area code.
    ['55 99999-8888', '+5555999998888'],
    ['+351 912 345 678', '+351912345678'],
    // Copied from a contact: invisible marks around it and a special dash.
    ['\u202a+55 48 99999\u20118888\u202c', '+5548999998888'],
    // As WhatsApp shows an old mobile, without the extra 9.
    ['+55 48 9999-8888', '+5548999998888'],
  ])('reads "%s" as %s', (input, expected) => {
    expect(parsePhone(input)).toBe(expected)
  })

  it.each(['', '99999-8888', '048 99999-8888', 'Carla'])('refuses "%s"', (input) => {
    expect(parsePhone(input)).toBeUndefined()
  })
})

it('formats Brazilian numbers and leaves the others alone', () => {
  expect(formatPhone('+5548999998888')).toBe('(48) 99999-8888')
  expect(formatPhone('+351912345678')).toBe('+351912345678')
})
