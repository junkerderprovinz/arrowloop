// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { pick } from '../testPick'
import { Choice } from './Field'

const options = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
  { value: 'c', label: 'Gamma', flag: 'gb' },
]

afterEach(cleanup)

describe('a closed dropdown', () => {
  it('steps on the wheel while it has focus', () => {
    const onChange = vi.fn()
    render(<Choice value="a" options={options} onChange={onChange} label="Pick" />)
    const trigger = screen.getByRole('combobox', { name: 'Pick' })
    trigger.focus()
    fireEvent.wheel(trigger, { deltaY: 100 })
    expect(onChange).toHaveBeenCalledWith('b')
  })

  it('lets the page scroll past it without focus', () => {
    const onChange = vi.fn()
    render(<Choice value="a" options={options} onChange={onChange} label="Pick" />)
    const passed = fireEvent.wheel(screen.getByRole('combobox', { name: 'Pick' }), { deltaY: 100 })
    expect(onChange).not.toHaveBeenCalled()
    expect(passed).toBe(true)
  })
})

describe('an open dropdown', () => {
  it('takes the option clicked, with its flag', async () => {
    const onChange = vi.fn()
    render(<Choice value="a" options={options} onChange={onChange} label="Pick" />)
    await pick(document.body, 'Pick', 'Gamma')
    expect(onChange).toHaveBeenCalledWith('c')
    expect(document.querySelector('.fi-gb')).not.toBeNull()
  })
})
