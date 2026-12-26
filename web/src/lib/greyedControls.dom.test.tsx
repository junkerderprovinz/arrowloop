// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Button } from './glimstone/Button'
import { IconTipButton } from './glimstone/IconTipButton'
import { TextField } from './glimstone/TextField'
import { Toggle } from './glimstone/Toggle'

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
afterEach(cleanup)

const shakes = (el: Element) => waitFor(() => expect(el.classList.contains('glim-shake')).toBe(true))

describe('a greyed control shakes when it is pressed', () => {
  it('as a button', async () => {
    render(<Button label="Save" labelKey="edit.save" disabled />)
    const button = screen.getByRole('button', { name: 'Save' })
    fireEvent.pointerDown(button)
    await shakes(button)
  })

  it('as a button of a glyph alone', async () => {
    render(
      <IconTipButton tip="Remove" disabled>
        <svg />
      </IconTipButton>,
    )
    const button = screen.getByRole('button', { name: 'Remove' })
    fireEvent.pointerDown(button)
    await shakes(button)
  })

  it('as a text field', async () => {
    render(<TextField label="Name" value="" onChange={() => {}} disabled />)
    const field = screen.getByLabelText('Name')
    fireEvent.pointerDown(field)
    await shakes(field)
  })

  it('as a switch, whole and unflipped, once it says why it is refused', async () => {
    const onChange = vi.fn()
    render(<Toggle label="OLED" checked={false} onChange={onChange} refused="Only while Dark is chosen" />)
    const track = screen.getByRole('switch', { name: 'OLED' })
    fireEvent.click(track)
    await shakes(track.closest('.glim-toggle')!)
    expect(onChange).not.toHaveBeenCalled()
  })
})
