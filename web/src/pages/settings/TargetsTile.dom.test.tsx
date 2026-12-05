// @vitest-environment jsdom
// The Targets tile carries the folders this instance shares with its paired
// devices, which reach them as targets of their own.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', async (original) => ({
  ...(await original<typeof import('../../lib/api')>()),
  api: {
    settings: () => Promise.resolve({ shares: [{ id: 'photos', name: 'Photos', path: '/mnt/photos', write: false }] }),
    remotes: () => new Promise(() => undefined),
    volumes: () => new Promise(() => undefined),
  },
}))

import { en } from '../../lib/i18n'
import { setNavPin } from '../../lib/navPins'
import { TargetsTile } from './TargetsTile'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('the Targets tile', () => {
  it('lists the shared folders where this instance pairs', async () => {
    render(<TargetsTile page={<p>every target</p>} shares />)
    expect(await screen.findByRole('heading', { name: new RegExp(`^${en['shares.title']}`) })).toBeTruthy()
    expect(await screen.findByText('Photos')).toBeTruthy()
    expect(screen.getByText('every target')).toBeTruthy()
  })

  it('keeps the shared folders once the page moves to the sidebar', async () => {
    setNavPin('targets', true)
    render(<TargetsTile page={<p>every target</p>} shares />)
    expect(await screen.findByRole('heading', { name: new RegExp(`^${en['shares.title']}`) })).toBeTruthy()
    expect(screen.queryByText('every target')).toBeNull()
  })

  it('shares nothing where the engine cannot pair', () => {
    render(<TargetsTile page={<p>every target</p>} shares={false} />)
    expect(screen.queryByRole('heading', { name: new RegExp(`^${en['shares.title']}`) })).toBeNull()
  })
})
