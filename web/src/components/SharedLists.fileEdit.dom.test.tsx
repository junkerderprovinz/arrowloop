// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../lib/api'

const listText = vi.fn()
const saveList = vi.fn()
const toast = vi.fn()

vi.mock('../lib/api', async (original) => {
  const real = await original<typeof import('../lib/api')>()
  return { ...real, api: { ...real.api, listText: (n: string) => listText(n), saveList: (n: string, t: string) => saveList(n, t) } }
})
vi.mock('../lib/toast', () => ({ useToast: () => toast }))

import { SharedListEditor } from './SharedLists'

globalThis.ResizeObserver ??= class {
  observe() {}
  disconnect() {}
  unobserve() {}
} as unknown as typeof ResizeObserver

const FILES = { rsync: ['*.log', '**/*.log/**'] }
const TEXT = '# logs from the nightly job\n*.log\n\n; and the cache\ncache/\n'

beforeEach(() => {
  listText.mockReset().mockResolvedValue({ name: 'rsync', text: TEXT, file: '/config/lists/rsync.txt' })
  saveList.mockReset()
  toast.mockReset()
})
afterEach(cleanup)

function editor() {
  render(<SharedListEditor sets={{}} files={FILES} folder="/config/lists" onChange={vi.fn()} editFiles />)
}

async function startEditing() {
  editor()
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
  return (await screen.findByDisplayValue(/nightly job/)) as HTMLTextAreaElement
}

describe('a list read from a file, on the settings card', () => {
  it('opens the file as it is written, comments and blank lines too', async () => {
    const box = await startEditing()
    expect(listText).toHaveBeenCalledWith('rsync')
    expect(box.value).toBe(TEXT)
    expect(box.readOnly).toBe(false)
    expect(box.className).toContain('glim-input--mono')
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy()
  })

  it('keeps the line that names the file while it is edited', async () => {
    await startEditing()
    expect(screen.getByText(/\/config\/lists\/rsync\.txt/)).toBeTruthy()
  })

  it('saves the text as typed and says so', async () => {
    saveList.mockResolvedValue({ name: 'rsync', text: 'x', file: '/config/lists/rsync.txt', patterns: ['*.tmp', '**/*.tmp/**'] })
    const box = await startEditing()
    const typed = `${TEXT}*.tmp\n`
    fireEvent.change(box, { target: { value: typed } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(toast).toHaveBeenCalledWith('List rsync saved', 'success'))
    expect(saveList).toHaveBeenCalledWith('rsync', typed)
    const shown = screen.getByDisplayValue(/\*\.tmp/) as HTMLTextAreaElement
    expect(shown.readOnly).toBe(true)
    expect(shown.value).toBe('*.tmp\n**/*.tmp/**')
  })

  it('shows a refusal at the line it names and keeps what was typed', async () => {
    saveList.mockRejectedValue(new ApiError('line 3 is "/", which would match the whole job', 400, 'list-line', { line: '3' }))
    const box = await startEditing()
    const typed = '# fine\n*.log\n/\n'
    fireEvent.change(box, { target: { value: typed } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    const message = await screen.findByText('line 3 is "/", which would match the whole job')
    expect(message).toBeTruthy()
    expect((screen.getByDisplayValue(/# fine/) as HTMLTextAreaElement).value).toBe(typed)
    const marked = document.querySelectorAll('[data-refused]')
    expect([...marked].map((n) => n.textContent)).toEqual(['3'])
    expect(toast).not.toHaveBeenCalled()
  })

  it('puts the list back unchanged on cancel', async () => {
    const box = await startEditing()
    fireEvent.change(box, { target: { value: 'something else' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(saveList).not.toHaveBeenCalled()
    expect((screen.getByDisplayValue(/\*\.log/) as HTMLTextAreaElement).readOnly).toBe(true)
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy()
  })

  it('stays read-only where the card is not asked to edit files', () => {
    render(<SharedListEditor sets={{}} files={FILES} folder="/config/lists" onChange={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
  })
})
