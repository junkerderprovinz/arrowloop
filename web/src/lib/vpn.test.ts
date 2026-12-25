import { describe, expect, it } from 'vitest'

import { vpnChoiceNote } from './vpn'

const tunnel = { id: 'home' }

describe('the note under a job choice of VPN', () => {
  it('warns when the VPN the job names is gone', () => {
    expect(vpnChoiceNote(true, [tunnel], 'work')).toBe('edit.vpnGone')
    expect(vpnChoiceNote(true, [], 'work')).toBe('edit.vpnGone')
  })

  it('warns when the engine has no VPN for the one the job names', () => {
    expect(vpnChoiceNote(false, [], 'home')).toBe('edit.vpnNotHere')
  })

  it('stays away while the VPN the job names is there, or the job names none', () => {
    expect(vpnChoiceNote(false, [], '')).toBeNull()
    expect(vpnChoiceNote(true, [tunnel], 'home')).toBeNull()
    expect(vpnChoiceNote(true, [tunnel], '')).toBeNull()
  })
})
