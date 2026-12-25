import { describe, expect, it } from 'vitest'

import { handedLook, lookFragment } from './windowLook'

describe('the look a window on another instance opens in', () => {
  it('arrives as the choices the page keeps in storage', () => {
    expect(handedLook(lookFragment({ theme: 'dark', oled: true, lang: 'pt-BR' }))).toEqual({
      'arrowloop.theme': 'dark',
      'arrowloop.lang': 'pt-BR',
      'glim-oled': '1',
    })
    expect(handedLook(lookFragment({ theme: 'light', oled: false, lang: 'de' }))).toEqual({
      'arrowloop.theme': 'light',
      'arrowloop.lang': 'de',
    })
  })

  it('is empty for an address that names none', () => {
    expect(handedLook('')).toEqual({})
    expect(handedLook('#jobs')).toEqual({})
  })
})
