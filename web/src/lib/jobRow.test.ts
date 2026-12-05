import { describe, expect, it } from 'vitest'

import { rowMenu, rowStatus, wayLine } from './jobRow'

describe('the way line of a job row', () => {
  it('keeps the left side left of the arrow in every reading direction', () => {
    expect(wayLine('/data/photos', 'leftToRight', 'nas:photos')).toBe('⁦⁨/data/photos⁩ → ⁨nas:photos⁩⁩')
  })

  it('draws the arrow of each direction', () => {
    expect(wayLine('a', 'both', 'b')).toContain(' ⇄ ')
    expect(wayLine('a', 'rightToLeft', 'b')).toContain(' ← ')
  })
})

describe('the status of a job row', () => {
  it('shows a run that went well as the quiet dot with its time', () => {
    expect(rowStatus('last', 'Fri, 03:00', 'Failed')).toEqual({ tone: 'ok', label: 'Fri, 03:00' })
  })

  it('shows a failed run with the failure mark and its word', () => {
    expect(rowStatus('failed', 'Fri, 03:00', 'Failed')).toEqual({ tone: 'fail', label: 'Failed' })
  })

  it('leaves every other state to the badge that can lead somewhere', () => {
    for (const status of ['running', 'held', 'conflict', 'warned', 'paused', 'never', 'away', 'empty', 'stopped'] as const) {
      expect(rowStatus(status, 'Fri, 03:00', 'Failed')).toBeUndefined()
    }
  })
})

describe('the More menu of a job row', () => {
  it('gives each entry the glyph of its key and keeps the separators', () => {
    const select = () => {}
    const items = rowMenu(
      [
        { label: 'Pause', labelKey: 'jobs.pause', onSelect: select, tip: 'why' },
        '-',
        { label: 'Move up', labelKey: 'jobs.moveUp', onSelect: select, disabled: true },
      ],
      (key) => `glyph:${key}`,
    )
    expect(items).toEqual([
      { label: 'Pause', glyph: 'glyph:jobs.pause', onSelect: select, disabled: undefined },
      '-',
      { label: 'Move up', glyph: 'glyph:jobs.moveUp', onSelect: select, disabled: true },
    ])
  })
})
