import { describe, expect, it } from 'vitest'

import { sameRun } from './sameRun'

const run = (ID: number, Job: string, Started: string) => ({ ID, Job, Started })

describe('sameRun', () => {
  it('finds a stored run by its id', () => {
    const runs = [run(8, 'photos', '2026-12-06T10:00:00Z'), run(7, 'photos', '2026-12-06T09:00:00Z')]
    expect(sameRun(runs, run(7, 'photos', '2026-12-06T09:00:00Z'))).toBe(runs[1])
  })

  it('finds a run that was going under the record it was stored as', () => {
    const runs = [run(9, 'photos', '2026-12-06T10:00:00.5Z'), run(8, 'photos', '2026-12-06T09:00:00Z')]
    expect(sameRun(runs, run(-3, 'photos', '2026-12-06T10:00:00.5Z'))).toBe(runs[0])
  })

  it('does not take another job that started at the same moment', () => {
    const runs = [run(9, 'music', '2026-12-06T10:00:00Z')]
    expect(sameRun(runs, run(-3, 'photos', '2026-12-06T10:00:00Z'))).toBeUndefined()
  })

  it('does not match a stored run by its start alone', () => {
    const runs = [run(9, 'photos', '2026-12-06T10:00:00Z')]
    expect(sameRun(runs, run(4, 'photos', '2026-12-06T10:00:00Z'))).toBeUndefined()
  })
})
