// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Plan, Resolution } from '../lib/api'

const plan: Plan = {
  actions: [
    { path: 'report.docx', kind: 'copy', from: 'left', to: 'right', reason: { code: 'changed' } as never },
    { path: 'old.txt', kind: 'delete', to: 'right', reason: { code: 'deleted' } as never },
  ],
  dirs: [],
  skipped: [],
  passedOver: [],
  unchanged: 0,
  agreed: 0,
}
const run = vi.fn((_job: string, _only?: string[], _resolve?: Record<string, Resolution>, _shown?: unknown) =>
  Promise.resolve({ job: 'docs', status: 'started' }),
)

class ApiError extends Error {
  constructor(
    message: string,
    public failure?: { code: string },
  ) {
    super(message)
  }
}
let planned = () => Promise.resolve(plan)

vi.mock('../lib/api', () => ({
  ApiError,
  api: {
    plan: () => planned(),
    run: (job: string, only?: string[], resolve?: Record<string, Resolution>, shown?: unknown) =>
      run(job, only, resolve, shown),
  },
}))

const { Preview } = await import('./Preview')

globalThis.ResizeObserver ??= class {
  observe() {}
  disconnect() {}
  unobserve() {}
} as unknown as typeof ResizeObserver

afterEach(cleanup)

describe('the preview', () => {
  it('runs each ticked row as what it showed, not only by its path', async () => {
    render(<Preview job="docs" onDone={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: /Run 2 of 2/ }))

    await waitFor(() => expect(run).toHaveBeenCalled())
    expect(run.mock.calls[0][3]).toEqual({
      'report.docx': { kind: 'copy', from: 'left', to: 'right' },
      'old.txt': { kind: 'delete', to: 'right' },
    })
  })

  it('says in words why it could not plan, where the engine named the failure', async () => {
    planned = () => Promise.reject(new ApiError('list FTP: 421 "Maximum login limit has been reached."', { code: 'tooManyLogins' }))
    try {
      render(<Preview job="docs" onDone={() => undefined} />)
      expect(await screen.findByText(/turned down another login/)).toBeTruthy()
    } finally {
      planned = () => Promise.resolve(plan)
    }
  })

  it('names a folder left out for good apart from the work left for later', async () => {
    plan.passedOver = [{ path: 'Personal Vault', reason: { code: 'sealed', vars: { side: 'left' } } as never }]
    try {
      render(<Preview job="docs" onDone={() => undefined} />)
      expect(await screen.findByRole('heading', { level: 3, name: 'Left out for good' })).toBeTruthy()
      expect(screen.getByText('Personal Vault')).toBeTruthy()
      expect(screen.queryByRole('heading', { level: 3, name: 'Left for later' })).toBeNull()
    } finally {
      plan.passedOver = []
    }
  })
})

describe('the preview of a job that moves its files over', () => {
  it('names a file that leaves its side as moved, with the way it goes', async () => {
    planned = () =>
      Promise.resolve({
        ...plan,
        actions: [{ path: 'IMG_0001.jpg', kind: 'relocate', from: 'left', to: 'right', reason: { code: 'newLeft' } as never }],
      })
    try {
      render(<Preview job="camera" onDone={() => undefined} />)
      const row = (await screen.findByText('IMG_0001.jpg')).parentElement!
      expect(row.textContent).toContain('move')
      expect(row.textContent).toContain('left → right')
    } finally {
      planned = () => Promise.resolve(plan)
    }
  })
})

describe('a conflict the job settles by itself', () => {
  const settled: Plan = {
    ...plan,
    actions: [
      {
        path: 'report.docx',
        kind: 'conflict',
        reason: { code: 'bothChanged' } as never,
        left: { path: 'report.docx', size: 5, mod: '2026-01-01T10:00:00Z' },
        right: { path: 'report.docx', size: 6, mod: '2026-01-01T11:00:00Z' },
        resolve: 'right',
      },
    ],
  }

  it('starts on the version the run would keep', async () => {
    planned = () => Promise.resolve(settled)
    try {
      render(<Preview job="docs" onDone={() => undefined} />)
      const picked = await screen.findByRole('tab', { selected: true })
      expect(picked.textContent).toBe('Keep right')
    } finally {
      planned = () => Promise.resolve(plan)
    }
  })

  it('sends keeping both when somebody picks it', async () => {
    planned = () => Promise.resolve(settled)
    run.mockClear()
    try {
      render(<Preview job="docs" onDone={() => undefined} />)
      fireEvent.click(await screen.findByRole('tab', { name: 'Keep both' }))
      fireEvent.click(screen.getByRole('button', { name: /Run 1 of 1/ }))
      await waitFor(() => expect(run).toHaveBeenCalled())
      expect(run.mock.calls[0][2]).toEqual({ 'report.docx': 'both' })
    } finally {
      planned = () => Promise.resolve(plan)
    }
  })
})

describe('the files too young to go', () => {
  it('are counted beside the unchanged files, apart from the work left for later', async () => {
    plan.young = 3
    try {
      render(<Preview job="docs" onDone={() => undefined} />)
      expect(await screen.findByText(/Not old enough yet: 3/)).toBeTruthy()
      expect(screen.queryByRole('heading', { level: 3, name: 'Left for later' })).toBeNull()
    } finally {
      delete plan.young
    }
  })
})

describe('Escape on the preview', () => {
  function open() {
    const onDone = vi.fn()
    render(
      <>
        <button type="button">Elsewhere</button>
        <Preview job="docs" onDone={onDone} />
      </>,
    )
    return onDone
  }

  it('leaves the page alone while the focus is elsewhere on it', async () => {
    const onDone = open()
    await screen.findByRole('button', { name: /Run 2 of 2/ })
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' })
    elsewhere.focus()
    fireEvent.keyDown(elsewhere, { key: 'Escape' })
    expect(onDone).not.toHaveBeenCalled()
  })

  it('closes the preview from inside it', async () => {
    const onDone = open()
    const runButton = await screen.findByRole('button', { name: /Run 2 of 2/ })
    runButton.focus()
    fireEvent.keyDown(runButton, { key: 'Escape' })
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('only closes an info bubble that is open', async () => {
    const onDone = open()
    await screen.findByRole('button', { name: /Run 2 of 2/ })
    const back = screen.getByRole('button', { name: 'Back' })
    fireEvent.focus(back)
    expect(await screen.findByRole('tooltip')).toBeTruthy()
    fireEvent.keyDown(back, { key: 'Escape' })
    expect(onDone).not.toHaveBeenCalled()
    expect(screen.queryByRole('tooltip')).toBeNull()
  })
})
