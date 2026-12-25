// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ConnectionRow } from './ConnectionRow'

afterEach(cleanup)

const TEXT = { test: '', edit: 'Edit', remove: 'Remove' }

describe('a connection row', () => {
  it('asks on its own Remove button and removes on the second press', () => {
    const onRemove = vi.fn()
    render(<ConnectionRow name="nas" mark={null} text={TEXT} onRemove={onRemove} />)
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(onRemove).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Really remove?' }))
    expect(onRemove).toHaveBeenCalledOnce()
  })

  it('asks before an action that names a question and runs the others at once', () => {
    const refuse = vi.fn()
    const approve = vi.fn()
    render(
      <ConnectionRow
        name="laptop"
        mark={null}
        text={TEXT}
        actions={[
          { id: 'refuse', label: 'Refuse', labelKey: null, ask: { question: 'Refuse laptop?' }, onClick: refuse },
          { id: 'approve', label: 'Approve', labelKey: null, onClick: approve },
        ]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    expect(approve).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Refuse' }))
    expect(refuse).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Refuse laptop?' }))
    expect(refuse).toHaveBeenCalledOnce()
  })
})
