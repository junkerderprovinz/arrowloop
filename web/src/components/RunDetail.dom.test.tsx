// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Job, RunEntry } from '../lib/api'
import { Places } from '../lib/places'

const entries = vi.fn(() => Promise.resolve([] as RunEntry[]))

vi.mock('../lib/api', () => ({
  api: { runEntries: () => entries() },
}))

const { RunDetail } = await import('./RunDetail')

afterEach(cleanup)

const code = { name: 'code', left: 'V:\\', right: 'E:\\backup\\code' } as Job

describe('a run that met a folder it could not read', () => {
  it('names the folder, the side and that nothing in it was touched', async () => {
    entries.mockResolvedValueOnce([
      { Kind: 'skip', Side: 'left', Path: 'claude/tmp/tmphqr9i89k', Note: 'unreadable', Size: 0 },
      { Kind: 'skip', Side: 'left', Path: 'claude/tmp/tmpq0x1', Note: 'vanished', Size: 0 },
      { Kind: 'copy', Side: 'right', Path: 'notes.md', Note: '', Size: 12 },
    ])
    render(
      <Places.Provider value={{ jobs: [code], drives: [], targets: [] }}>
        <RunDetail run={7} job="code" />
      </Places.Provider>,
    )

    expect(await screen.findByText('Folder could not be read in V:')).toBeTruthy()
    expect(screen.getByText('Folder disappeared in V: while being read')).toBeTruthy()
    expect(screen.getByText('claude/tmp/tmphqr9i89k')).toBeTruthy()
    expect(
      screen.getAllByText('Nothing in it was copied or deleted on either side. The next run tries again.'),
    ).toHaveLength(2)
    // The engine's code is for the interface, not for the reader.
    expect(screen.queryByText('unreadable')).toBeNull()
  })
})

describe('a run that only read both sides', () => {
  const listed: RunEntry = {
    Kind: 'list',
    Side: 'left',
    Path: '',
    Note: 'Files on the left: 2, listed in 100ms.',
    Size: 0,
    Code: 'listed',
    Vars: { side: 'left', files: '2', period: '100ms', seconds: '0.1' },
  }

  it('shows how it read them and that it found nothing to do', async () => {
    entries.mockResolvedValueOnce([
      listed,
      { Kind: 'compare', Side: '', Path: '', Note: 'Files to compare: 2.', Size: 0, Code: 'comparing', Vars: { files: '2' } },
    ])
    render(
      <Places.Provider value={{ jobs: [code], drives: [], targets: [] }}>
        <RunDetail run={7} job="code" />
      </Places.Provider>,
    )

    expect(await screen.findByText('Files on the left: 2, listed in 0.1 s.')).toBeTruthy()
    expect(screen.getByText('Files to compare: 2.')).toBeTruthy()
    expect(screen.getByText('This run found nothing to do.')).toBeTruthy()
  })

  it('says nothing of the kind while it still runs', async () => {
    entries.mockResolvedValueOnce([listed])
    render(
      <Places.Provider value={{ jobs: [code], drives: [], targets: [] }}>
        <RunDetail run={-1} job="code" running />
      </Places.Provider>,
    )

    expect(await screen.findByText('Files on the left: 2, listed in 0.1 s.')).toBeTruthy()
    expect(screen.queryByText('This run found nothing to do.')).toBeNull()
  })
})
