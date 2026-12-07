// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { JobGroupWindow } from './JobGroupWindow'

afterEach(cleanup)

const open = (color?: string) => {
  const onSave = vi.fn()
  render(<JobGroupWindow group={{ id: 'g1', name: 'Backup', color }} taken={[]} onSave={onSave} onClose={() => {}} />)
  const window = within(screen.getByRole('dialog', { name: 'Edit group' }))
  return { window, onSave, colors: within(window.getByRole('radiogroup', { name: 'Colour' })) }
}

describe('the window of a group', () => {
  it('stores a palette colour by its name', () => {
    const { window, onSave, colors } = open()
    fireEvent.click(colors.getByRole('radio', { name: 'Teal' }))
    fireEvent.click(window.getByRole('button', { name: 'Save' }))
    expect(onSave).toHaveBeenCalledWith({ id: 'g1', name: 'Backup', color: 'teal' })
  })

  it('reads a colour somebody mixed and keeps it', () => {
    const { window, onSave, colors } = open('#AABBCC')
    expect(colors.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true')).toEqual([])
    expect(window.getByRole('button', { name: 'Own colour #aabbcc' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(window.getByRole('button', { name: 'Save' }))
    expect(onSave).toHaveBeenCalledWith({ id: 'g1', name: 'Backup', color: '#AABBCC' })
  })

  it('takes the colour off with No colour', () => {
    const { window, onSave, colors } = open('teal')
    expect(colors.getByRole('radio', { name: 'Teal' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(colors.getByRole('radio', { name: 'No colour' }))
    fireEvent.click(window.getByRole('button', { name: 'Save' }))
    expect(onSave).toHaveBeenCalledWith({ id: 'g1', name: 'Backup', color: undefined })
  })
})
