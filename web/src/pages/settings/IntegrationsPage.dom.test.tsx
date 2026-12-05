// @vitest-environment jsdom
// Integrations holds what this engine is linked with: the VPNs where it has
// them, and the fortress where it pairs.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ConnectInfo } from '../../lib/api'
import type { FortressInfo } from '../../lib/fortress'

const fortress = vi.fn()
vi.mock('../../lib/api', async (original) => ({
  ...(await original<typeof import('../../lib/api')>()),
  api: {
    capabilities: () => Promise.resolve({ window: false, pairing: true, vpn: false, version: 'test' }),
    connect: () => Promise.resolve(group),
    fortress: () => fortress(),
  },
}))

import { en } from '../../lib/i18n'
import { IntegrationsPage } from './IntegrationsPage'

globalThis.ResizeObserver ??= class {
  observe() {}
  disconnect() {}
  unobserve() {}
} as unknown as typeof ResizeObserver

const group = {
  active: true,
  connected: true,
  name: 'nas',
  members: [{ id: 'b'.repeat(40), name: 'attic', deployment: 'container' }],
  away: [],
} as unknown as ConnectInfo

const outside: FortressInfo = {
  joined: false,
  phrase: false,
  device: 'nas',
  defaultDevice: 'nas',
  passwordSet: true,
  members: [],
  permissions: [],
  removed: [],
  removedHere: false,
  phraseChanged: false,
}

/** The card a heading titles. */
const cardOf = (heading: HTMLElement) => heading.closest<HTMLElement>('.glim-panel')!

beforeEach(() => {
  localStorage.clear()
  fortress.mockReset()
})
afterEach(cleanup)

describe('the Integrations tile', () => {
  it('gives the fortress a card titled Fortress that says where ArrowLoop stands and joins one', async () => {
    fortress.mockResolvedValue(outside)
    render(<IntegrationsPage />)
    const card = cardOf(await screen.findByRole('heading', { name: en['fortress.title'] }))
    expect(within(card).getByText('Not in a fortress yet')).toBeTruthy()
    expect(within(card).getByRole('button', { name: 'Join a fortress' })).toBeTruthy()
  })

  it('shows the phrase, its change and leaving once ArrowLoop is in a fortress', async () => {
    fortress.mockResolvedValue({ ...outside, joined: true, phrase: true })
    render(<IntegrationsPage />)
    const card = cardOf(await screen.findByRole('heading', { name: en['fortress.title'] }))
    expect(within(card).getByRole('button', { name: 'Show phrase' })).toBeTruthy()
    expect(screen.queryByText('Not in a fortress yet')).toBeNull()
  })

  it('draws no fortress where the engine cannot read one', async () => {
    fortress.mockRejectedValue(new Error('offline'))
    render(<IntegrationsPage />)
    await waitFor(() => expect(fortress).toHaveBeenCalled())
    expect(screen.queryByRole('heading', { name: en['fortress.title'] })).toBeNull()
  })
})
