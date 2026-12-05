import { describe, expect, it } from 'vitest'

import { byJobOrder, jobNamesInOrder, stepJob, withArrivals } from './jobOrder'

describe('the job order', () => {
  it('follows the job list, with a job it does not hold after the others by name', () => {
    expect(['gone', 'photos', 'Archiv', 'music'].sort(byJobOrder(['photos', 'music']))).toEqual([
      'photos',
      'music',
      'Archiv',
      'gone',
    ])
  })

  it('names every job once', () => {
    expect(jobNamesInOrder(['music', 'photos', 'music', 'old'], ['photos', 'music'])).toEqual(['photos', 'music', 'old'])
  })

  it('steps a job one place and stops at either end', () => {
    expect(stepJob(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c'])
    expect(stepJob(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b'])
    expect(stepJob(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c'])
    expect(stepJob(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c'])
  })
})

describe('a list that changes mid-drag', () => {
  it('draws the jobs of a group opened under the held one below its heading', () => {
    const live = ['notes', 'group:backup', 'music']
    const ids = ['notes', 'music', 'group:backup', 'ssd', 'hdd']
    expect(withArrivals(live, ids)).toEqual(['notes', 'group:backup', 'ssd', 'hdd', 'music'])
  })

  it('drops what went and puts a newcomer at the top first', () => {
    expect(withArrivals(['a', 'b', 'c'], ['new', 'a', 'c'])).toEqual(['new', 'a', 'c'])
  })
})
