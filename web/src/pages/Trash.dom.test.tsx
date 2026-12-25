// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { TrashSide } from '../lib/api'
import { ToastProvider } from '../lib/toast'

const deleteTrash = vi.fn((..._: unknown[]) => Promise.resolve())
const emptyTrash = vi.fn(() => Promise.resolve())

vi.mock('../lib/api', () => ({ ApiError: class extends Error {}, api: { deleteTrash, emptyTrash } }))

const { Trash } = await import('./Trash')

globalThis.ResizeObserver ??= class {
  observe() {}
  disconnect() {}
  unobserve() {}
} as unknown as typeof ResizeObserver

function side(name: 'left' | 'right', paths: string[], bytes: number): TrashSide {
  return {
    job: 'docs',
    side: name,
    store: 'trash',
    dir: '.arrowloop/trash',
    total: paths.length,
    bytes,
    mark: '',
    entries: paths.map((path) => ({ path, runId: 'r1', remote: '', size: bytes / paths.length, filed: null, modified: '' })),
  }
}

afterEach(cleanup)

describe('the trash tiles', () => {
  it('give the size of a side that holds something', () => {
    render(
      <ToastProvider>
        <Trash sides={[side('left', ['a.txt', 'b.txt'], 2048), side('right', [], 0)]} job="" onJob={() => {}} onChanged={() => {}} onCheck={() => {}} />
      </ToastProvider>,
    )
    expect(screen.getAllByText('2 in the trash, 2.0 KB').length).toBeGreaterThan(0)
  })

  it('leave the size off a side whose trash is empty', () => {
    render(
      <ToastProvider>
        <Trash sides={[side('left', ['a.txt', 'b.txt'], 2048), side('right', [], 0)]} job="" onJob={() => {}} onChanged={() => {}} onCheck={() => {}} />
      </ToastProvider>,
    )
    expect(screen.queryByText(/0 B/)).toBeNull()
  })
})

describe('removing something for good', () => {
  const show = () =>
    render(
      <ToastProvider>
        <Trash sides={[side('left', ['a.txt'], 1024), side('right', ['b.txt'], 1024)]} job="" onJob={() => {}} onChanged={() => {}} onCheck={() => {}} />
      </ToastProvider>,
    )

  it('asks on the button of the entry and opens no window', async () => {
    show()
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete for good' })[0]!)
    expect(deleteTrash).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Really delete?' }))
    await waitFor(() => expect(deleteTrash).toHaveBeenCalledWith('docs', 'left', 'a.txt', 'r1'))
  })

  it('empties every side the page shows on the second press', async () => {
    show()
    const button = screen.getByRole('button', { name: 'Empty the trash' })
    fireEvent.click(button)
    expect(emptyTrash).not.toHaveBeenCalled()
    fireEvent.click(button)
    await waitFor(() => expect(emptyTrash).toHaveBeenCalledTimes(2))
  })
})
