import { describe, expect, it } from 'vitest'

import { percent, progressShare } from './progressShare'

describe('the share of a job done', () => {
  it('is what is done of the total', () => {
    expect(progressShare(30, 120)).toBe(0.25)
  })

  it('stops short of full against the last run’s count, which this one may pass', () => {
    expect(progressShare(120, 120, true)).toBe(0.99)
  })

  it('is unknown once the count passes the last run’s', () => {
    expect(progressShare(53240, 4101, true)).toBeNull()
  })

  it('is never more than full', () => {
    expect(progressShare(130, 120)).toBe(1)
  })

  it('is unknown without a total', () => {
    expect(progressShare(30, 0)).toBeNull()
  })

  it('reads as a whole percentage in the reader’s language', () => {
    expect(percent(0.256, 'en')).toBe('26%')
    expect(percent(0.256, 'de')).toBe('26 %')
  })
})
