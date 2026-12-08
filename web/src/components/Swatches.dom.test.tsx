// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { I18nProvider } from '../lib/i18n'
import { storedLook } from '../lib/look'
import { AccentSwatches, PaletteSwatches } from './Swatches'

const presets = [
  { name: 'Sunflower', hex: '#FCC419' },
  { name: 'Blue', hex: '#1D99F3' },
  { name: 'Green', hex: '#6FDC8C' },
]

afterEach(() => {
  cleanup()
  document.querySelector('.glim-picker-popover')?.remove()
  localStorage.clear()
})

const own = { own: 'Own colour', ownHint: 'Mix a colour of your own' }

describe('the accent swatches', () => {
  it('hold the presets as fixed examples that a click only chooses', () => {
    const onChange = vi.fn()
    render(<AccentSwatches presets={presets} value="#FCC419" text={own} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Blue' }).parentElement as HTMLElement)
    expect(onChange).toHaveBeenLastCalledWith('#1D99F3')
    expect(document.querySelector('.glim-picker-popover')).toBeNull()
  })

  it('end with a swatch of your own that opens the picker on the colour in force', () => {
    const onChange = vi.fn()
    render(<AccentSwatches presets={presets} value="#1D99F3" text={own} onChange={onChange} />)
    const buttons = screen.getAllByRole('button')
    const mine = screen.getByRole('button', { name: 'Own colour' })
    expect(buttons[buttons.length - 1]).toBe(mine)
    expect(mine.getAttribute('data-tip')).toBe('Mix a colour of your own')
    fireEvent.click(mine)
    expect(document.querySelector('.glim-picker-popover')).toBeTruthy()
    expect((screen.getByRole('textbox', { name: 'Hex code' }) as HTMLInputElement).value).toBe('#1D99F3')
  })

  it('wear a mixed colour on the own swatch, named by its hex, with no preset marked', () => {
    render(<AccentSwatches presets={presets} value="#123456" text={own} onChange={vi.fn()} />)
    const mine = screen.getByRole('button', { name: '#123456' })
    expect(mine.getAttribute('aria-pressed')).toBe('true')
    expect(mine.style.background).toBe('rgb(18, 52, 86)')
    for (const p of presets) expect(screen.getByRole('button', { name: p.name }).getAttribute('aria-pressed')).toBe('false')
  })
})

describe('the system colour swatch', () => {
  const system = { hex: '#1E9AF0', name: 'System colour', tip: 'Takes the colour of your system.' }

  it('stands first and stores the word, never the colour', () => {
    const onChange = vi.fn()
    render(
      <AccentSwatches
        presets={presets}
        value="#FCC419"
        system={system}
        onChange={onChange}
        text={own}
      />,
    )
    const swatch = screen.getByRole('button', { name: 'System colour' })
    expect(screen.getAllByRole('button')[0]).toBe(swatch)
    expect(swatch.getAttribute('data-tip')).toBe('Takes the colour of your system.')
    expect(swatch.style.background).toBe('rgb(30, 154, 240)')

    fireEvent.click(swatch.parentElement as HTMLElement)
    expect(onChange).toHaveBeenLastCalledWith('system')
  })

  it('is the only one marked while it is chosen, even beside a preset of nearly its colour', () => {
    render(
      <AccentSwatches
        presets={presets}
        value="system"
        system={system}
        onChange={vi.fn()}
        text={own}
      />,
    )
    expect(screen.getByRole('button', { name: 'System colour' }).getAttribute('aria-pressed')).toBe('true')
    for (const p of presets) expect(screen.getByRole('button', { name: p.name }).getAttribute('aria-pressed')).toBe('false')
  })

  it('is left out where the device has no colour of its own', () => {
    render(
      <AccentSwatches
        presets={presets}
        value="system"
        onChange={vi.fn()}
        text={own}
      />,
    )
    expect(screen.queryByRole('button', { name: 'System colour' })).toBeNull()
    for (const p of presets) expect(screen.getByRole('button', { name: p.name }).getAttribute('aria-pressed')).toBe('false')
  })
})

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
