import { describe, expect, it } from 'vitest'

import { arrange } from './jobGroups'
import { colorMatches, colorsInUse, listShown, NO_FILTER, PLAIN_LOOK, readLook, sortedNames, type Facts } from './jobListView'

const facts = new Map<string, Facts>([
  ['notes', { lastRun: '2026-12-01T10:00:00Z', created: '2026-01-05T00:00:00Z', color: 'red' }],
  ['Music', { lastRun: '2026-12-03T10:00:00Z', nextRun: '2026-12-06T08:00:00Z', created: '2026-02-01T00:00:00Z' }],
  ['archive', { nextRun: '2026-12-05T20:00:00Z', created: '2026-03-01T00:00:00Z', color: '#123456' }],
  ['photos', { lastRun: '2026-11-30T10:00:00Z' }],
])
const names = ['notes', 'Music', 'archive', 'photos']

describe('the job list in an order of its own', () => {
  it('keeps the manual order', () => {
    expect(sortedNames(names, facts, 'manual', 'en')).toEqual(names)
  })

  it('puts the latest run first and jobs that never ran last', () => {
    expect(sortedNames(names, facts, 'lastRun', 'en')).toEqual(['Music', 'notes', 'photos', 'archive'])
  })

  it('puts the soonest next run first and jobs without a schedule last, in their manual order', () => {
    expect(sortedNames(names, facts, 'nextRun', 'en')).toEqual(['archive', 'Music', 'notes', 'photos'])
  })

  it('puts the newest job first', () => {
    expect(sortedNames(names, facts, 'created', 'en')).toEqual(['archive', 'Music', 'notes', 'photos'])
  })

  it('sorts names from A to Z whatever their case', () => {
    expect(sortedNames(names, facts, 'name', 'en')).toEqual(['archive', 'Music', 'notes', 'photos'])
  })
})

describe('a colour the filter asks for', () => {
  it('matches a palette colour, none, or any mixed one', () => {
    expect(colorMatches('red', 'red')).toBe(true)
    expect(colorMatches(undefined, 'none')).toBe(true)
    expect(colorMatches('#123456', 'own')).toBe(true)
    expect(colorMatches('red', 'own')).toBe(false)
    expect(colorMatches('teal', '')).toBe(true)
  })
})

describe('the colours a filter offers', () => {
  it('are the ones jobs and groups wear, the palette in its order and mixed ones after it', () => {
    expect(colorsInUse(['teal', undefined, '#AABBCC', 'red', 'teal', '', '#112233'])).toEqual(['red', 'teal', '#112233', '#aabbcc'])
  })
})

describe('the list as it shows', () => {
  const groups = [
    { id: 'backup', name: 'Backup', color: 'teal' },
    { id: 'media', name: 'Media' },
  ]
  const arranged = arrange(
    [
      { name: 'notes' },
      { name: 'Music', group: 'media' },
      { name: 'archive', group: 'backup' },
      { name: 'photos', group: 'media' },
    ],
    groups,
  )

  it('sorts inside each group and leaves the groups in their own order', () => {
    const shown = listShown(arranged, facts, NO_FILTER, 'lastRun', 'en')
    expect(shown.groups.map((g) => g.group.id)).toEqual(['backup', 'media'])
    expect(shown.groups[1]!.jobs).toEqual(['Music', 'photos'])
  })

  it('puts the groups in A to Z order too when the jobs go by name', () => {
    const shown = listShown(arranged, facts, NO_FILTER, 'name', 'en')
    expect(shown.groups.map((g) => g.group.name)).toEqual(['Backup', 'Media'])
    const back = listShown({ ...arranged, groups: [...arranged.groups].reverse() }, facts, NO_FILTER, 'name', 'en')
    expect(back.groups.map((g) => g.group.name)).toEqual(['Backup', 'Media'])
  })

  it('shows a job whose name holds the text, under its group', () => {
    const shown = listShown(arranged, facts, { text: 'PHO', color: '' }, 'manual', 'en')
    expect(shown.loose).toEqual([])
    expect(shown.groups).toEqual([{ group: groups[1], jobs: ['photos'] }])
  })

  it('shows a group whose name holds the text with all its jobs', () => {
    const shown = listShown(arranged, facts, { text: 'media', color: '' }, 'manual', 'en')
    expect(shown.groups).toEqual([{ group: groups[1], jobs: ['Music', 'photos'] }])
  })

  it('shows a group in the colour asked for with its jobs, and a job by the colour it mixed', () => {
    const shown = listShown(arranged, facts, { text: '', color: 'teal' }, 'manual', 'en')
    expect(shown.loose).toEqual([])
    expect(shown.groups).toEqual([{ group: groups[0], jobs: ['archive'] }])
    expect(listShown(arranged, facts, { text: '', color: 'own' }, 'manual', 'en').groups).toEqual([
      { group: groups[0], jobs: ['archive'] },
    ])
  })

  it('takes the colour of its group for a job without one, where both filters apply', () => {
    const plain = new Map(facts)
    plain.set('archive', { created: '2026-03-01T00:00:00Z' })
    expect(listShown(arranged, plain, { text: 'arch', color: 'teal' }, 'manual', 'en').groups).toEqual([
      { group: groups[0], jobs: ['archive'] },
    ])
    expect(listShown(arranged, facts, { text: 'arch', color: 'teal' }, 'manual', 'en').groups).toEqual([])
  })

  it('leaves out every group with nothing that matches', () => {
    const shown = listShown(arranged, facts, { text: 'zzz', color: '' }, 'manual', 'en')
    expect(shown).toEqual({ loose: [], groups: [] })
  })
})

describe('the look kept for the list', () => {
  it('reads back what was stored', () => {
    expect(readLook('{"sort":"name","filter":{"text":"pho","color":"teal"}}')).toEqual({ sort: 'name', filter: { text: 'pho', color: 'teal' } })
  })

  it('falls back to the plain list for anything it does not know', () => {
    expect(readLook(null)).toEqual(PLAIN_LOOK)
    expect(readLook('not json')).toEqual(PLAIN_LOOK)
    expect(readLook('{"sort":"size","filter":7}')).toEqual(PLAIN_LOOK)
  })
})
