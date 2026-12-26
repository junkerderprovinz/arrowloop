// @vitest-environment jsdom
// The Security tile is GlimStone's sign-in tile on the kit's sign-in. While
// ARROWLOOP_PASSWORD_HASH sets the password, its card says so in place of the
// controls the interface cannot use.
import { EMPTY_ART } from '@glimstone/core'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let fromEnv = false
let names = { asks: false, allowed: [] as string[], waiting: [] as string[] }
vi.mock('../lib/api', async (actual) => ({
  ...(await actual<typeof import('../lib/api')>()),
  api: {
    hosts: () => Promise.resolve(names),
    capabilities: () => Promise.resolve({ window: false, security: true, passwordFromEnv: fromEnv, version: 'test' }),
    key: () => Promise.reject(new Error('no key here')),
  },
}))

import { en } from '../lib/i18n.data'
import { ToastProvider } from '../lib/toast'
import { Security } from './Security'

window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  addEventListener() {},
  removeEventListener() {},
})) as unknown as typeof window.matchMedia
globalThis.ResizeObserver ??= class {
  observe() {}
  disconnect() {}
  unobserve() {}
} as unknown as typeof ResizeObserver

const SIGNED_IN = { role: 'admin', via: 'password', owner: true, password: true, twoFactor: false, recoveryLeft: 0, fresh: true, askPassword: true }
const ANSWERS: Record<string, unknown> = {
  options: { open: false, owner: true, minPassword: 12, signedIn: true, passkeys: true, services: [] },
  me: null,
  settings: { askPassword: true },
  roles: { roles: ['admin'], serviceRole: 'admin' },
  'methods/oidc': null,
}

beforeEach(() => {
  fromEnv = false
  names = { asks: false, allowed: [], waiting: [] }
  ANSWERS.me = SIGNED_IN
  ANSWERS['methods/oidc'] = { services: [] }
  vi.stubGlobal('fetch', async (url: string) => {
    const path = url.replace(/^.*\/api\/signin\/v1\//, '')
    return new Response(JSON.stringify(ANSWERS[path] ?? {}), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function show() {
  render(
    <ToastProvider>
      <Security />
    </ToastProvider>,
  )
}

const row = (name: string) => document.querySelector<HTMLElement>(`[data-signin-row="${name}"]`)
const card = (name: string) => document.querySelector<HTMLElement>(`[data-signin-card="${name}"]`)
/** The button that sets up a way in, at the end of the sign-in card. */
const wayIn = (label: string) => within(card('signIn')!).getByRole<HTMLButtonElement>('button', { name: label })

describe('the Security tile', () => {
  it('lets the password be changed and removed where the interface sets it', async () => {
    show()
    await waitFor(() => expect(row('password')).not.toBeNull())
    const password = within(row('password')!)
    expect(await password.findByRole('button', { name: 'Change' })).toBeTruthy()
    expect(password.getByRole('button', { name: 'Remove password' })).toBeTruthy()
    expect(wayIn(en['signin.tile.twoFactor.setupTitle'])).toBeTruthy()
    expect(card('accounts')).toBeNull()
  })

  it('says where the password comes from while ARROWLOOP_PASSWORD_HASH sets it', async () => {
    fromEnv = true
    show()
    expect(await screen.findByText(/^Set through ARROWLOOP_PASSWORD_HASH/)).toBeTruthy()
    expect(row('password')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Remove password' })).toBeNull()
    expect(wayIn(en['signin.tile.twoFactor.setupTitle'])).toBeTruthy()
  })

  it('keeps a greyed button on two-factor, passkeys and sessions until there is a password', async () => {
    ANSWERS.me = { role: 'admin', via: 'open', owner: true, password: false, twoFactor: false, recoveryLeft: 0, fresh: true }
    show()
    await waitFor(() => expect(card('sessions')).not.toBeNull())
    expect(card('signIn')!.textContent).toContain('No password yet')
    for (const label of [en['signin.tile.twoFactor.setupTitle'], 'Add a passkey']) expect(wayIn(label).disabled).toBe(true)
    expect(within(card('sessions')!).getByRole<HTMLButtonElement>('button', { name: 'Sign out all others' }).disabled).toBe(true)
    expect(card('sessions')!.textContent).toContain("Ready once there's a password")
    expect(wayIn('Set a password').disabled).toBe(false)
    expect(within(card('tokens')!).getByRole('button', { name: 'Create a token' })).toBeTruthy()
  })

  it('shows the house picture of a card that waits for a password', async () => {
    ANSWERS.me = { role: 'admin', via: 'open', owner: true, password: false, twoFactor: false, recoveryLeft: 0, fresh: true }
    show()
    await waitFor(() => expect(card('sessions')).not.toBeNull())
    const art = 'signin-sessions-waiting'
    expect(EMPTY_ART[art]).toContain(`id="${art}-`)
    expect(card('sessions')!.querySelector(`.glim-empty-art svg [id^="${art}-"]`)).not.toBeNull()
    expect(card('sessions')!.querySelector('.glim-empty-glyph')).toBeNull()
  })

  it.each(['open', 'noSignIn'])('lists the allowed names while anyone comes in as %s', async (via) => {
    ANSWERS.me = { role: 'admin', via, owner: true, password: via === 'noSignIn', twoFactor: false, recoveryLeft: 0, fresh: true }
    names = { asks: true, allowed: ['files.example.com'], waiting: [] }
    show()
    expect(await screen.findByText('files.example.com')).toBeTruthy()
  })

  it("offers a new token the two scopes in ArrowLoop's own words", async () => {
    show()
    await waitFor(() => expect(card('tokens')).not.toBeNull())
    fireEvent.click(await within(card('tokens')!).findByRole('button', { name: 'Create a token' }))
    expect(await screen.findByText('Status and log')).toBeTruthy()
    expect(screen.getByText('Everything')).toBeTruthy()
  })

  it('offers no sign-in service, but keeps the card of one that is set up', async () => {
    show()
    await waitFor(() => expect(card('tokens')).not.toBeNull())
    expect(card('services')).toBeNull()

    cleanup()
    ANSWERS['methods/oidc'] = {
      services: [{ id: 's1', provider: 'pocketid', name: 'Pocket ID', issuer: 'https://id.example.com', on: true, tested: true, role: 'admin' }],
    }
    show()
    await waitFor(() => expect(card('services')?.textContent).toContain('Pocket ID'))
  })

  it('leaves the key to the settings backup, which carries it', async () => {
    show()
    await waitFor(() => expect(card('tokens')).not.toBeNull())
    expect(document.body.textContent).not.toContain('ARROWLOOP_APP_KEY')
  })
})
