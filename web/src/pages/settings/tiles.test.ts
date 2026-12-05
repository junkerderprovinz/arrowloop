import { describe, expect, it } from 'vitest'

import { settingsTiles } from './tiles'

const ids = (...can: Parameters<typeof settingsTiles>) => settingsTiles(...can).map((tile) => tile.id)

describe('the settings tiles', () => {
  it('offer Integrations for the fortress where the engine pairs but has no VPN', () => {
    expect(ids(true, true, false)).toContain('integrations')
  })

  it('leave Integrations out where the engine neither pairs nor has a VPN', () => {
    expect(ids(true, false, false)).not.toContain('integrations')
  })
})
