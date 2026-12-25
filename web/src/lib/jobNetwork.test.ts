import { describe, expect, it } from 'vitest'

import { limitsAfterImport, limitsAfterRestore, networkWritten, sharedLimits, withWifi } from './jobNetwork'

/** What reaches the file, which never holds an undefined field. */
const inFile = (job: Parameters<typeof networkWritten>[0]) => JSON.parse(JSON.stringify(networkWritten(job)))

describe('the network settings a job is saved with', () => {
  it('leave out what allows every network and the wait the engine has anyway', () => {
    expect(inFile({ noMobile: false, noRoaming: false, wifis: [], reconnectFor: '3m0s' })).toEqual({})
    expect(inFile({})).toEqual({})
  })

  it('keep every limit and a wait of the job alone', () => {
    const job = { noMobile: true, noRoaming: true, wifis: ['Home'], reconnectFor: '10m' }
    expect(inFile(job)).toEqual(job)
  })

  it('carry the rest of the job along', () => {
    expect(inFile({ name: 'Photos', foldCase: false, state: 'old.db' } as object)).toEqual({ name: 'Photos', foldCase: false, state: 'old.db' })
  })
})

describe('adding a wifi to a list', () => {
  it('trims the name and puts it last', () => {
    expect(withWifi(['Home'], ' Office ')).toEqual(['Home', 'Office'])
  })

  it('takes no blank and no name twice', () => {
    expect(withWifi(['Home'], '  ')).toEqual(['Home'])
    expect(withWifi(['Home'], 'Home')).toEqual(['Home'])
  })
})

describe('the limits a new job starts with', () => {
  it('are those every job has', () => {
    expect(sharedLimits([{ noMobile: true, noRoaming: true }, { noMobile: true, noRoaming: true, wifis: ['Home'] }])).toEqual({ noMobile: true, noRoaming: true })
    expect(sharedLimits([{ noMobile: true, noRoaming: true }, { noMobile: true }])).toEqual({ noMobile: true })
  })

  it('are none where the jobs differ or there is no job yet', () => {
    expect(sharedLimits([{ noMobile: true }, { noRoaming: true }, {}])).toEqual({})
    expect(sharedLimits([])).toEqual({})
  })
})

const job = (name: string, own: Parameters<typeof networkWritten>[0] = {}) => ({ name, ...own })

describe('the jobs of a restored backup', () => {
  it('take the limits every job had before when they say nothing of networks', () => {
    const before = [job('A', { noMobile: true }), job('B', { noMobile: true, noRoaming: true })]
    expect(limitsAfterRestore(before, [job('C'), job('D')])).toEqual([job('C', { noMobile: true }), job('D', { noMobile: true })])
  })

  it('stay as they are when any of them names a network setting', () => {
    for (const own of [{ noMobile: true }, { noRoaming: true }, { wifis: ['Home'] }]) {
      expect(limitsAfterRestore([job('A', { noMobile: true })], [job('C', own), job('D')])).toBeNull()
    }
  })

  it('stay as they are when the jobs before shared no limit, or there is none to limit', () => {
    expect(limitsAfterRestore([job('A', { noMobile: true }), job('B')], [job('C')])).toBeNull()
    expect(limitsAfterRestore([], [job('C')])).toBeNull()
    expect(limitsAfterRestore([job('A', { noMobile: true })], [])).toBeNull()
  })
})

describe('the jobs an import adds', () => {
  const before = [job('A', { noMobile: true }), job('B', { noMobile: true, noRoaming: true })]

  it('take the limits every job had before, and those jobs stay as they are', () => {
    expect(limitsAfterImport(before, [...before, job('C')])).toEqual([...before, job('C', { noMobile: true })])
  })

  it('keep to their own where they name a network setting', () => {
    const own = job('C', { wifis: ['Home'] })
    expect(limitsAfterImport(before, [...before, own, job('D')])).toEqual([...before, own, job('D', { noMobile: true })])
    expect(limitsAfterImport(before, [...before, own])).toBeNull()
  })

  it('need no change when the jobs before shared no limit or none was added', () => {
    expect(limitsAfterImport([job('A')], [job('A'), job('C')])).toBeNull()
    expect(limitsAfterImport([], [job('C')])).toBeNull()
    expect(limitsAfterImport(before, before)).toBeNull()
  })
})
