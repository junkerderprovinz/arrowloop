// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'

import { ACCENTS, applyAccent } from './appearance'

const share = (ramp: 'light' | 'dark') => document.documentElement.style.getPropertyValue(`--accent-select-share-${ramp}`)

afterEach(() => applyAccent(undefined))

describe('the selection tint', () => {
  it('keeps the stylesheet share for every preset', () => {
    for (const { hex } of ACCENTS) {
      applyAccent(hex)
      expect([share('light'), share('dark')], hex).toEqual(['', ''])
    }
  })

  it('takes less of a pale accent on the dark ramp, so the words keep 4.5:1', () => {
    applyAccent('#FFFF00')
    expect(share('light')).toBe('')
    expect(parseFloat(share('dark'))).toBeLessThan(30)
  })

  it('lets go of the smaller share when a preset comes back', () => {
    applyAccent('#FFFF00')
    applyAccent(ACCENTS[1]!.hex)
    expect(share('dark')).toBe('')
  })
})
