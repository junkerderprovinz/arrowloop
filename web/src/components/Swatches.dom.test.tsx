// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { I18nProvider } from '../lib/i18n'
import { PaletteSwatches } from './Swatches'

afterEach(() => {
  cleanup()
  document.querySelector('.glim-picker-popover')?.remove()
  localStorage.clear()
})

describe('the colour picker of a swatch', () => {
  it('names its parts in the chosen language', () => {
    localStorage.setItem('arrowloop.lang', 'de')
    render(
      <I18nProvider>
        <PaletteSwatches palette={['#123456']} onChange={vi.fn()} />
      </I18nProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: '#123456' }))
    expect(screen.getAllByRole('slider').map((s) => s.getAttribute('aria-label'))).toEqual([
      'Sättigung und Helligkeit',
      'Farbton',
    ])
    expect(screen.getByRole('textbox', { name: 'Hex-Code' })).toBeTruthy()
  })
})
