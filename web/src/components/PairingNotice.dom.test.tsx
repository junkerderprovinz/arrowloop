// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { api, type ConnectInfo } from '../lib/api'
import { reopenNotices } from '../lib/notice'
import { PairingMovesNoFiles } from './PairingNotice'

afterEach(() => {
  cleanup()
  reopenNotices()
  localStorage.clear()
  vi.restoreAllMocks()
})

function group(members: number): ConnectInfo {
  return {
    active: members > 0,
    members: Array.from({ length: members }, (_, i) => ({
      id: `m${i}`,
      name: `pc${i}`,
      deployment: 'desktop' as const,
      approved: true,
      reached: true,
    })),
    away: [],
  } as unknown as ConnectInfo
}

const text = /no files go through the pairing/

describe('the pairing note in the job editor', () => {
  it('tells a paired instance that files need a target', async () => {
    vi.spyOn(api, 'connect').mockResolvedValue(group(1))
    render(<PairingMovesNoFiles />)
    expect(await screen.findByText(text)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'How it works' }).getAttribute('href')).toContain('installing/#from-the-phone-to-a-computer')
  })

  it('says nothing on an instance without a group', async () => {
    const asked = vi.spyOn(api, 'connect').mockResolvedValue(group(0))
    render(<PairingMovesNoFiles />)
    await waitFor(() => expect(asked).toHaveBeenCalled())
    expect(screen.queryByText(text)).toBeNull()
  })

  it('stays away once closed', async () => {
    vi.spyOn(api, 'connect').mockResolvedValue(group(2))
    render(<PairingMovesNoFiles />)
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }))
    expect(screen.queryByText(text)).toBeNull()

    cleanup()
    render(<PairingMovesNoFiles />)
    await waitFor(() => expect(api.connect).toHaveBeenCalledTimes(2))
    expect(screen.queryByText(text)).toBeNull()
  })
})
