// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Duplicates } from '../lib/api'

let answer: Duplicates = { job: 'camera', side: 'left', groups: [], wasted: 0, scanned: 2, unhashable: 0 }

vi.mock('../lib/api', () => ({
  api: { duplicates: () => Promise.resolve(answer) },
}))

const { DupesPanel } = await import('./DupesPanel')

afterEach(cleanup)

describe('the duplicate search', () => {
  it('says how many files it could not compare when it found no duplicates', async () => {
    answer = { ...answer, scanned: 2, unhashable: 2 }
    render(<DupesPanel job="camera" />)
    fireEvent.click(screen.getByRole('button', { name: /left/i }))
    expect(await screen.findByText(/could not be hashed, and so were not compared: 2/)).toBeTruthy()
  })

  it('reports no duplicates plainly when every file was compared', async () => {
    answer = { ...answer, scanned: 2, unhashable: 0 }
    render(<DupesPanel job="camera" />)
    fireEvent.click(screen.getByRole('button', { name: /left/i }))
    expect(await screen.findByText('No duplicates among 2 files.')).toBeTruthy()
    expect(screen.queryByText(/could not be hashed/)).toBeNull()
  })
})
