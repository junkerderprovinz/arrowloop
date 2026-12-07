import { describe, expect, it } from 'vitest'

import { en, type Translate } from './i18n.data'
import { newShareId, pairedDevices, shareChoice, unlisted, withShare, withoutShare } from './shares'
import type { ConnectInfo } from './api'

const t: Translate = (key, vars) =>
  Object.entries(vars ?? {}).reduce<string>((s, [k, v]) => s.replace(`{${k}}`, String(v)), en[key])

describe('a new share id', () => {
  it('is short, plain and taken by no other share', () => {
    let calls = 0
    // The first draw collides with a share that exists.
    const random = () => (calls++ < 8 ? 0 : 0.5)
    const first = newShareId([], () => 0)
    const id = newShareId([first], random)
    expect(id).toMatch(/^[a-z0-9]{8}$/)
    expect(id).not.toBe(first)
  })
})

describe('the shares list', () => {
  const docs = { id: 'docs', name: 'Documents', path: '/home/a/docs' }
  const photos = { id: 'photos', name: 'Photos', path: '/home/a/photos', write: true }

  it('takes a new share at its end and an edited one in its place', () => {
    expect(withShare([docs], photos)).toEqual([docs, photos])
    const renamed = { ...docs, name: 'Papers' }
    expect(withShare([docs, photos], renamed)).toEqual([renamed, photos])
  })

  it('drops a removed share and keeps the others', () => {
    expect(withoutShare([docs, photos], 'docs')).toEqual([photos])
  })
})

describe('the devices a paired-device target can point at', () => {
  const group = {
    members: [
      { id: 'b', name: 'Bravo', deployment: 'phone', approved: true, reached: true },
      { id: 'w', name: 'Waiting', deployment: 'server', approved: false, reached: true },
    ],
    away: [{ id: 'a', name: 'Alpha', deployment: 'desktop', lastSeen: 1 }],
  } as unknown as ConnectInfo

  it('lists the approved ones, those away too, by name', () => {
    expect(pairedDevices(group)).toEqual([
      { id: 'a', name: 'Alpha', away: true },
      { id: 'b', name: 'Bravo', away: false },
    ])
  })

  it('lists none outside a group', () => {
    expect(pairedDevices(null)).toEqual([])
  })
})

describe('a shared folder in the chooser', () => {
  it('says when the folder may only be read', () => {
    expect(shareChoice({ id: 'docs', name: 'Documents' }, t)).toBe('Documents (read only)')
    expect(shareChoice({ id: 'docs', write: true }, t)).toBe('docs')
  })
})

describe('a device whose folders could not be listed', () => {
  it('asks for an update where the device answered from before shared folders', () => {
    expect(unlisted(new Error('no such address for the group: GET /api/peer/v1/shares'))).toBe('targets.peer.older')
  })

  it('reads as out of reach otherwise', () => {
    expect(unlisted(new Error('could not connect to the paired device'))).toBe('targets.peer.unreachable')
  })
})
