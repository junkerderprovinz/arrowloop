// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'

import { rainbowState } from './appearance'
import { applyLook, storedLook, type Look } from './look'

const root = document.documentElement

afterEach(() => {
  localStorage.clear()
  root.removeAttribute('style')
  root.removeAttribute('data-tone')
})

function look(over: Partial<Look> = {}): Look {
  return {
    shape: 'soft',
    accent: '#FCC419',
    rainbow: rainbowState(),
    light: 'edge',
    glyphs: 'filled',
    layout: 'cards',
    tone: undefined,
    toneStrength: 'soft',
    ...over,
  }
}

describe('the stored look', () => {
  it('survives a reload', () => {
    localStorage.setItem('glim-appearance', JSON.stringify({ shape: 'square', accent: '#123456' }))
    expect(storedLook()).toEqual({ shape: 'square', accent: '#123456' })
  })

  it('keeps a found leaf, which no picker offers', () => {
    localStorage.setItem('glim-appearance', JSON.stringify({ shape: 'leaf' }))
    expect(storedLook().shape).toBe('leaf')
  })

  it('drops a shape it does not know, so the default applies', () => {
    localStorage.setItem('glim-appearance', JSON.stringify({ shape: 'blob', accent: '#123456' }))
    expect(storedLook()).toEqual({ accent: '#123456' })
  })

  it('keeps a ground tone and its strength', () => {
    localStorage.setItem('glim-appearance', JSON.stringify({ tone: '#1d99f3', toneStrength: 'strong' }))
    expect(storedLook()).toEqual({ tone: '#1d99f3', toneStrength: 'strong' })
  })

  it('drops a tone that is no colour and a strength it does not know', () => {
    localStorage.setItem('glim-appearance', JSON.stringify({ tone: 'blue', toneStrength: 'loud' }))
    expect(storedLook()).toEqual({})
  })
})

describe('a look put on the page', () => {
  it('leans the stone toward its tone at its strength', () => {
    applyLook(look({ tone: '#1D99F3', toneStrength: 'strong' }))
    expect(root.style.getPropertyValue('--tone')).toBe('#1D99F3')
    expect(root.getAttribute('data-tone')).toBe('strong')
  })

  it('lets the stone follow the accent again once the tone is cleared', () => {
    applyLook(look({ tone: '#1D99F3' }))
    applyLook(look())
    expect(root.style.getPropertyValue('--tone')).toBe('')
    expect(root.getAttribute('data-tone')).toBe('soft')
  })

  it('opens the next load in the same tone', () => {
    applyLook(look({ tone: '#1D99F3', toneStrength: 'neutral' }))
    expect(storedLook()).toMatchObject({ accent: '#FCC419', tone: '#1D99F3', toneStrength: 'neutral' })
    applyLook(look())
    expect(storedLook().tone).toBeUndefined()
  })
})
