// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { api, type ConnectInfo } from '../lib/api'
import { pick } from '../testPick'
import { PeerPick } from './PeerTarget'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const group = {
  active: true,
  members: [{ id: 'bravo-id', name: 'Bravo', deployment: 'desktop', approved: true, reached: true }],
  away: [{ id: 'alpha-id', name: 'Alpha', deployment: 'phone', lastSeen: 1 }],
} as unknown as ConnectInfo

function Form({ start = {} }: { start?: Record<string, string> }) {
  const [values, setValues] = useState<Record<string, string>>(start)
  return (
    <>
      <PeerPick values={values} onChange={(next) => setValues((prev) => ({ ...prev, ...next }))} />
      <output data-testid="values">{JSON.stringify(values)}</output>
    </>
  )
}

const values = () => JSON.parse(screen.getByTestId('values').textContent ?? '{}')

describe('the paired-device target form', () => {
  it('picks a device of the group and one of its shared folders', async () => {
    vi.spyOn(api, 'connect').mockResolvedValue(group)
    const asked = vi.spyOn(api, 'instanceShares').mockResolvedValue([
      { id: 'docs', name: 'Documents', write: true },
      { id: 'music', name: 'Music' },
    ])
    render(<Form />)
    await screen.findByRole('combobox', { name: 'Device' })
    await pick(document.body, 'Device', 'Bravo')
    expect(asked).toHaveBeenCalledWith('bravo-id')
    await pick(document.body, 'Shared folder', 'Music (read only)')
    expect(values()).toEqual({ member: 'bravo-id', share: 'music' })
  })

  it('offers a device that is away under its name', async () => {
    vi.spyOn(api, 'connect').mockResolvedValue(group)
    vi.spyOn(api, 'instanceShares').mockRejectedValue(new Error('unreachable'))
    render(<Form />)
    await screen.findByRole('combobox', { name: 'Device' })
    await pick(document.body, 'Device', 'Alpha (away)')
    expect(await screen.findByText(/cannot be reached right now/)).toBeTruthy()
    expect(values()).toEqual({ member: 'alpha-id', share: '' })
  })

  it('asks for an update on a device from before shared folders, which did answer', async () => {
    vi.spyOn(api, 'connect').mockResolvedValue(group)
    vi.spyOn(api, 'instanceShares').mockRejectedValue(new Error('no such address for the group: GET /api/peer/v1/shares'))
    render(<Form start={{ member: 'bravo-id' }} />)
    expect(await screen.findByText(/runs an older ArrowLoop/)).toBeTruthy()
    expect(screen.queryByText(/cannot be reached right now/)).toBeNull()
  })

  it('leads to the pairing page when there is no other device', async () => {
    vi.spyOn(api, 'connect').mockResolvedValue({ ...group, members: [], away: [] })
    render(<Form />)
    expect(await screen.findByText('No other device is paired yet')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Pairing' }))
    expect(window.location.pathname).toBe('/settings/pairing')
  })

  it('asks a device that shares no folder again', async () => {
    vi.spyOn(api, 'connect').mockResolvedValue(group)
    vi.spyOn(api, 'instanceShares').mockResolvedValueOnce([]).mockResolvedValue([{ id: 'photos', name: 'Photos' }])
    render(<Form start={{ member: 'bravo-id' }} />)
    expect(await screen.findByText('This device shares no folder yet')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }))
    expect(await screen.findByRole('combobox', { name: 'Shared folder' })).toBeTruthy()
  })
})
