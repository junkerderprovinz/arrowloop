// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { Dialog } from './Dialog'
import { Menu } from './Menu'

afterEach(cleanup)

function Page() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Menu label="More" labelKey="list.more" items={[{ label: 'Remove', labelKey: 'edit.remove', onSelect: () => setOpen(true) }]} />
      {open && (
        <Dialog title="Remove" onClose={() => setOpen(false)}>
          <p>Gone for good.</p>
        </Dialog>
      )}
    </>
  )
}

describe('a menu', () => {
  it('opened by the pointer, holds its first row unlit until a key is pressed', () => {
    render(<Page />)
    const more = screen.getByRole('button', { name: 'More' })
    fireEvent.pointerDown(more)
    fireEvent.click(more)
    const menu = screen.getByRole('menu')
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Remove' }))
    expect(menu.hasAttribute('data-pointer')).toBe(true)

    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(menu.hasAttribute('data-pointer')).toBe(false)
  })

  it('opened by a key, lights its first row at once', () => {
    render(<Page />)
    const more = screen.getByRole('button', { name: 'More' })
    fireEvent.keyDown(more, { key: 'Enter' })
    fireEvent.click(more)
    expect(screen.getByRole('menu').hasAttribute('data-pointer')).toBe(false)
  })

  it('hands the focus back to its button once a window opened from it closes', () => {
    render(<Page />)
    const more = screen.getByRole('button', { name: 'More' })
    more.focus()
    fireEvent.click(more)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove' }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(more)
  })

  it('draws a line between groups that the arrow keys step over', () => {
    const none = () => undefined
    render(
      <Menu
        label="More"
        labelKey="list.more"
        items={[
          { label: 'Duplicate', labelKey: 'edit.duplicate', onSelect: none },
          '-',
          { label: 'Remove', labelKey: 'edit.remove', onSelect: none },
        ]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getAllByRole('separator')).toHaveLength(1)
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' })
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Remove' }))
  })
})

describe('a destructive entry', () => {
  it('stands in the menu like every other entry, with no line before it and no red', () => {
    render(
      <Menu
        label="More"
        labelKey="list.more"
        items={[
          { label: 'Edit', labelKey: 'job.edit', onSelect: () => undefined },
          { label: 'Remove', labelKey: 'edit.remove', onSelect: () => undefined },
        ]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    const menu = screen.getByRole('menu')
    const [edit, remove] = screen.getAllByRole('menuitem')
    expect(remove!.className).toBe(edit!.className)
    expect(remove!.className).not.toMatch(/fail|danger|red|border/)
    expect(menu.querySelector('hr, [role="separator"]')).toBeNull()
  })
})
