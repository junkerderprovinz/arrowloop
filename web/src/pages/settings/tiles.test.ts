import { describe, expect, it } from 'vitest'

import { settingsTiles } from './tiles'

const ids = (...can: Parameters<typeof settingsTiles>) => settingsTiles(...can).map((tile) => tile.id)

describe('the settings tiles', () => {
  it('offer Integrations for the VPNs', () => {
    expect(ids(true, false, true)).toContain('integrations')
  })

  it('leave Integrations out where the engine has no VPN, since the fortress stands on Pairing', () => {
    expect(ids(true, true, false)).not.toContain('integrations')
    expect(ids(true, false, false)).not.toContain('integrations')
  })
})
