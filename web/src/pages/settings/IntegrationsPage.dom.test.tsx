// @vitest-environment jsdom
// Integrations holds the VPNs this engine's jobs can go through. The fortress
// stands with the pairing it extends.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const fortress = vi.fn()
vi.mock('../../lib/api', async (original) => ({
  ...(await original<typeof import('../../lib/api')>()),
  api: {
    capabilities: () => Promise.resolve({ window: false, pairing: true, vpn: true, version: 'test' }),
    vpn: () => Promise.resolve({ tunnels: [], providers: [] }),
    jobs: () => Promise.resolve([]),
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

afterEach(cleanup)

describe('the Integrations tile', () => {
  it('leaves the fortress to the Pairing tile', async () => {
    render(<IntegrationsPage />)
    await screen.findByRole('heading', { name: new RegExp(`^${en['vpn.title']}`) })
    expect(screen.queryByRole('heading', { name: en['fortress.title'] })).toBeNull()
    expect(fortress).not.toHaveBeenCalled()
  })
})
