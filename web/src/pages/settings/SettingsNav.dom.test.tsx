// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { TileId } from '../../lib/routes'

// Every request stays out, so the pages draw what they show while they read.
vi.mock('../../lib/api', async (actual) => ({
  ...(await actual<typeof import('../../lib/api')>()),
  api: new Proxy({}, { get: () => () => new Promise(() => undefined) }),
}))

const { Settings } = await import('./Settings')
const { groupTiles, settingsTiles } = await import('./tiles')

globalThis.ResizeObserver ??= class {
  observe() {}
  disconnect() {}
  unobserve() {}
} as unknown as typeof ResizeObserver
window.matchMedia ??= ((media: string) => ({
  matches: false,
  media,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
})) as unknown as typeof window.matchMedia

const look = {} as Parameters<typeof Settings>[0]['look']

function open(tile: TileId | null) {
  render(
    <Settings tile={tile} tiles={settingsTiles(true, true, true)} look={look} version="1.0.0" window={null} onWindow={() => undefined} targets={<p>every target</p>} />,
  )
}

let width = 0

beforeEach(() => {
  localStorage.clear()
  width = 0
  window.history.replaceState(null, '', '/settings')
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('the settings list', () => {
  it('lists the pages in their groups, each a link to its own address', () => {
    open(null)
    const nav = screen.getByRole('navigation', { name: 'Settings' })
    const groups = within(nav).getAllByRole('group')
    expect(groups.map((g) => g.getAttribute('aria-labelledby') && document.getElementById(g.getAttribute('aria-labelledby')!)?.textContent)).toEqual([
      'App',
      'Sync',
      'Access',
      'About',
    ])
    expect(within(groups[0]!).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/settings/general', '/settings/look', '/settings/notifications'])
    expect(within(groups[3]!).getAllByRole('link').map((a) => a.textContent)).toEqual(['Info'])
  })

  it('marks the open page as the rail marks its place', () => {
    open('targets')
    const chosen = screen.getByRole('link', { current: 'page' })
    expect(chosen.textContent).toBe('Targets')
    expect(chosen.classList.contains('glim-active')).toBe(true)
    expect(screen.getByText('every target')).toBeTruthy()
  })

  it('opens a page from its row without leaving the app', () => {
    open(null)
    fireEvent.click(screen.getByRole('link', { name: 'Pairing' }))
    expect(window.location.pathname).toBe('/settings/pairing')
  })

  it('leads from a page back to the list', () => {
    open('targets')
    fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
    expect(window.location.pathname).toBe('/settings')
  })

  it('stands above the page with no search field of its own', () => {
    open('targets')
    expect(within(screen.getByRole('navigation', { name: 'Settings' })).queryByRole('searchbox')).toBeNull()
    expect(screen.queryByRole('searchbox')).toBeNull()
  })

  it('opens the page that was open last where there is room beside the list', () => {
    width = 900
    localStorage.setItem('arrowloop.settingsTile', 'safety')
    open(null)
    expect(window.location.pathname).toBe('/settings/safety')
  })

  it('keeps a page the build leaves out from opening by memory', () => {
    width = 900
    localStorage.setItem('arrowloop.settingsTile', 'nothing')
    open(null)
    expect(window.location.pathname).toBe('/settings/general')
  })

  it('groups each page once, in the order the pages come', () => {
    expect(groupTiles(settingsTiles(false, false, false)).map((g) => [g.group, g.tiles.map((x) => x.id)])).toEqual([
      ['app', ['general', 'look', 'notifications']],
      ['sync', ['sync', 'safety', 'targets']],
      ['access', ['apps']],
      ['about', ['info']],
    ])
  })
})
