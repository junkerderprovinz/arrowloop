import { describe, expect, it } from 'vitest'
import { dropRows, groupRows, moveRows } from '@glimstone/core'

import { arrange, arrangedItems, hueOf, itemState, moveGroup, ownColor, rowId } from './jobGroups'
import type { JobStatus } from './jobList'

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
    const arranged = arrange(jobs, groups)
    const rows = groupRows(arrangedItems(arranged), groups, new Set(['backup']))
    expect(rows.map(rowId)).toEqual(['Notes', 'Music', 'group:backup', 'group:photos'])
  })

  it('files a job under the heading it was dropped below', () => {
    const arranged = arrange(jobs, groups)
    const rows = groupRows(arrangedItems(arranged), groups, new Set())
    // Music, last of the loose jobs, carried to the end of the list.
    expect(moveRows(rows, 1, rows.length - 1, arrangedItems(arranged), groups, new Set()).places).toEqual([
      { id: 'Notes', group: '' },
      { id: 'SSD to HDD', group: 'backup' },
      { id: 'HDD to cloud', group: 'backup' },
      { id: 'Music', group: 'photos' },
    ])
  })

  it('keeps the jobs of a folded group with it', () => {
    const arranged = arrange(jobs, groups)
    const folded = new Set(['backup'])
    const rows = groupRows(arrangedItems(arranged), groups, folded)
    expect(moveRows(rows, 1, rows.length - 1, arrangedItems(arranged), groups, folded).places).toEqual([
      { id: 'Notes', group: '' },
      { id: 'SSD to HDD', group: 'backup' },
      { id: 'HDD to cloud', group: 'backup' },
      { id: 'Music', group: 'photos' },
    ])
  })

  it('takes its row colour from the palette by name', () => {
    expect(hueOf('red')).toBe(0)
    expect(hueOf('magenta')).toBe(7)
    expect(hueOf('beige')).toBeUndefined()
    expect(hueOf(undefined)).toBeUndefined()
  })

  it('files a job dropped on a heading as the first of that group', () => {
    const arranged = arrange(jobs, groups)
    const rows = groupRows(arrangedItems(arranged), groups, new Set())
    expect(dropRows(rows, 0, 2, arrangedItems(arranged), groups, new Set())).toEqual([
      { id: 'Music', group: '' },
      { id: 'Notes', group: 'backup' },
      { id: 'SSD to HDD', group: 'backup' },
      { id: 'HDD to cloud', group: 'backup' },
    ])
  })

  it('moves a group past its neighbour and no further', () => {
    expect(moveGroup(groups, 'photos', -1).map((g) => g.id)).toEqual(['photos', 'backup'])
    expect(moveGroup(groups, 'photos', 1).map((g) => g.id)).toEqual(['backup', 'photos'])
    expect(moveGroup(groups, 'backup', -1).map((g) => g.id)).toEqual(['backup', 'photos'])
  })

  it('tells a colour of its own from one of the palette', () => {
    expect(ownColor('#1A2b3c')).toBe('#1a2b3c')
    expect(ownColor('teal')).toBeUndefined()
    expect(ownColor('#12345')).toBeUndefined()
    expect(ownColor(undefined)).toBeUndefined()
  })

  it('counts a job that waits on somebody as failed in its group, and one that ran well as fine', () => {
    const statuses: JobStatus[] = ['running', 'failed', 'held', 'conflict', 'last', 'paused', 'empty']
    expect(statuses.map(itemState)).toEqual([
      'running',
      'failed',
      'failed',
      'failed',
      'fine',
      'idle',
      'idle',
    ])
  })

  it('lists the jobs of the arranged list with their groups, the loose ones first', () => {
    expect(arrangedItems(arrange(jobs, groups))).toEqual([
      { id: 'Notes' },
      { id: 'Music' },
      { id: 'SSD to HDD', group: 'backup' },
      { id: 'HDD to cloud', group: 'backup' },
    ])
  })
})
