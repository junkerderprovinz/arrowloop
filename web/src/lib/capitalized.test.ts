import { describe, expect, it } from 'vitest'

import { capitalized, uncapitalized } from './capitalized'

describe('capitalized', () => {
  it('raises the first letter of a run count for a badge', () => {
    expect(capitalized('conflicts: 2', 'en')).toBe('Conflicts: 2')
    expect(capitalized('конфліктів: 2', 'uk')).toBe('Конфліктів: 2')
  })

  it('raises it the way the language does', () => {
    expect(capitalized('işler', 'tr')).toBe('İşler')
  })

  it('leaves a script without capitals as it is', () => {
    expect(capitalized('競合: 2', 'ja')).toBe('競合: 2')
  })
})

describe('uncapitalized', () => {
  it('lowers the first letter of a word for the middle of a line', () => {
    expect(uncapitalized('Heute', 'de')).toBe('heute')
    expect(uncapitalized('Σήμερα', 'el')).toBe('σήμερα')
  })

  it('leaves a script without capitals as it is', () => {
    expect(uncapitalized('今日', 'ja')).toBe('今日')
  })
})
