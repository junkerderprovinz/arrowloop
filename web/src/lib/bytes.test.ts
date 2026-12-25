import { describe, expect, it } from 'vitest'

import { bytes } from './bytes'

describe('a file size', () => {
  it('counts in steps of 1024 under the short names', () => {
    expect(bytes(51000, 'en')).toBe('50\u00a0KB')
    expect(bytes(3 * 1024 ** 3, 'en')).toBe('3.0\u00a0GB')
  })

  it('keeps the number and its unit on one line', () => {
    expect(bytes(0, 'en')).toBe('0\u00a0B')
    expect(bytes(700, 'en')).not.toContain(' ')
  })

  it('writes its number the way the language does', () => {
    expect(bytes(1200000, 'de')).toBe('1,1\u00a0MB')
  })
})
