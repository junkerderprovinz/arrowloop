import { describe, expect, it } from 'vitest'

import { reconnectTries } from './reconnect.data'

describe('the tries a job makes at a lost connection', () => {
  it('takes a number the engine accepts as it is', () => {
    expect(reconnectTries('1')).toBe(1)
    expect(reconnectTries('12')).toBe(12)
    expect(reconnectTries('100')).toBe(100)
  })

  it('holds a number past the limits at the nearest one', () => {
    expect(reconnectTries('0')).toBe(1)
    expect(reconnectTries('250')).toBe(100)
  })

  it('reads only the digits of what was typed', () => {
    expect(reconnectTries(' 8 ')).toBe(8)
    expect(reconnectTries('-3')).toBe(3)
  })

  it('has nothing to write for text without a digit', () => {
    expect(reconnectTries('')).toBeUndefined()
    expect(reconnectTries('many')).toBeUndefined()
  })
})
