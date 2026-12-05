import { describe, expect, it } from 'vitest'

import { arrange, dragIds, groupState, groupsInOrder, hueOf, intoGroup, moveGroup, ownColor, placedByGroups, placedFrom } from './jobGroups'

const groups = [
  { id: 'backup', name: 'Backup', color: 'teal' },
  { id: 'photos', name: 'Photos' },
]
const jobs = [
  { name: 'SSD to HDD', group: 'backup' },
  { name: 'Notes' },
  { name: 'HDD to cloud', group: 'backup' },
  { name: 'Music', group: 'gone' },
]

describe('job groups', () => {
  it('puts the jobs without a group first and every group after them, each in the list order', () => {
    expect(arrange(jobs, groups)).toEqual({
      loose: ['Notes', 'Music'],
      groups: [
        { group: groups[0], jobs: ['SSD to HDD', 'HDD to cloud'] },
        { group: groups[1], jobs: [] },
      ],
    })
  })

  it('drags a folded group as its heading alone', () => {
    const shown = dragIds(arrange(jobs, groups), new Set(['backup']))
    expect(shown).toEqual(['Notes', 'Music', 'group:backup', 'group:photos'])
  })

  it('files a job under the heading it was dropped below', () => {
    const arranged = arrange(jobs, groups)
    const dropped = ['Notes', 'group:backup', 'SSD to HDD', 'HDD to cloud', 'group:photos', 'Music']
    expect(placedFrom(dropped, arranged, new Set())).toEqual([
      { job: 'Notes', group: '' },
      { job: 'SSD to HDD', group: 'backup' },
      { job: 'HDD to cloud', group: 'backup' },
      { job: 'Music', group: 'photos' },
    ])
  })

  it('keeps the jobs of a folded group with it', () => {
    const arranged = arrange(jobs, groups)
    const dropped = ['Notes', 'group:backup', 'group:photos', 'Music']
    expect(placedFrom(dropped, arranged, new Set(['backup']))).toEqual([
      { job: 'Notes', group: '' },
      { job: 'SSD to HDD', group: 'backup' },
      { job: 'HDD to cloud', group: 'backup' },
      { job: 'Music', group: 'photos' },
    ])
  })

  it('takes its row colour from the palette by name', () => {
    expect(hueOf('red')).toBe(0)
    expect(hueOf('magenta')).toBe(7)
    expect(hueOf('beige')).toBeUndefined()
    expect(hueOf(undefined)).toBeUndefined()
  })

  it('files a job dropped on a heading as the first of that group', () => {
    const ids = ['Notes', 'Music', 'group:backup', 'SSD to HDD', 'HDD to cloud', 'group:photos']
    expect(intoGroup(ids, 'Music', 'photos')).toEqual(['Notes', 'group:backup', 'SSD to HDD', 'HDD to cloud', 'group:photos', 'Music'])
    expect(intoGroup(ids, 'Notes', 'backup')).toEqual(['Music', 'group:backup', 'Notes', 'SSD to HDD', 'HDD to cloud', 'group:photos'])
  })

  it('leaves a job where it is when dropped on the heading of its own group', () => {
    const ids = ['Notes', 'group:backup', 'SSD to HDD', 'HDD to cloud']
    expect(intoGroup(ids, 'HDD to cloud', 'backup')).toEqual(ids)
  })

  it('puts the groups in the order their headings were dropped in', () => {
    expect(groupsInOrder(['Notes', 'group:photos', 'Music', 'group:backup'], groups).map((g) => g.id)).toEqual(['photos', 'backup'])
  })

  it('moves a group past its neighbour and no further', () => {
    expect(moveGroup(groups, 'photos', -1).map((g) => g.id)).toEqual(['photos', 'backup'])
    expect(moveGroup(groups, 'photos', 1).map((g) => g.id)).toEqual(['backup', 'photos'])
    expect(moveGroup(groups, 'backup', -1).map((g) => g.id)).toEqual(['backup', 'photos'])
  })

  it('places every job by its group in the order of the groups, the loose ones first', () => {
    const arranged = arrange(jobs, groups)
    expect(placedByGroups(arranged, moveGroup(groups, 'photos', -1))).toEqual([
      { job: 'Notes', group: '' },
      { job: 'Music', group: '' },
      { job: 'SSD to HDD', group: 'backup' },
      { job: 'HDD to cloud', group: 'backup' },
    ])
  })

  it('tells a colour of its own from one of the palette', () => {
    expect(ownColor('#1A2b3c')).toBe('#1a2b3c')
    expect(ownColor('teal')).toBeUndefined()
    expect(ownColor('#12345')).toBeUndefined()
    expect(ownColor(undefined)).toBeUndefined()
  })

  it('says a group is running while one of its jobs is, and failed while one has', () => {
    expect(groupState(['last', 'running', 'failed'])).toEqual({ state: 'running', fine: 1, total: 3 })
    expect(groupState(['last', 'failed', 'held'])).toEqual({ state: 'failed', fine: 1, total: 3 })
    expect(groupState(['last', 'last'])).toEqual({ state: 'fine', fine: 2, total: 2 })
    expect(groupState([])).toEqual({ state: 'empty', fine: 0, total: 0 })
  })
})
