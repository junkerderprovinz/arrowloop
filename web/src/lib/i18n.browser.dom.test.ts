// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { applyStoredLanguage } from './i18n'
import { offeredLanguage } from './i18n.data'

function browserSpeaks(...tags: string[]) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(tags)
}

describe("the browser's language", () => {
  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('opens the app in the first language it has a table for', () => {
    browserSpeaks('xx-XX', 'fr-CA', 'en')
    applyStoredLanguage()
    expect(document.documentElement.lang).toBe('fr')
  })

  it('opens Norwegian Bokmål in Norwegian', () => {
    browserSpeaks('nb-NO', 'en-US')
    applyStoredLanguage()
    expect(document.documentElement.lang).toBe('no')
  })
})

describe('the table for a system language', () => {
  it.each([
    ['nb', 'no'],
    ['nb-NO', 'no'],
    ['nn_NO', 'no'],
    ['iw', 'he'],
    ['in-ID', 'id'],
    ['pt-BR', 'pt'],
    ['ZH-Hans', 'zh'],
  ])('of %s is %s', (tag, code) => {
    expect(offeredLanguage(tag)).toBe(code)
  })

  it.each(['fil', 'xx', ''])('of %s is none', (tag) => {
    expect(offeredLanguage(tag)).toBeUndefined()
  })
})
