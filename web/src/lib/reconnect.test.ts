import { describe, expect, it } from 'vitest'

import { reconnectForWritten } from './reconnect.data'

describe('the wait for a lost connection a job keeps', () => {
  it('is left out when cleared or as long as the one the engine has anyway', () => {
    for (const typed of ['', '3m', '180s', '3m0s']) expect(reconnectForWritten(typed), typed).toBeUndefined()
  })

  it('is written as typed otherwise', () => {
    expect(reconnectForWritten('10m')).toBe('10m')
    expect(reconnectForWritten('5s')).toBe('5s')
  })
})
