import { describe, expect, it } from 'vitest'

import { en } from './i18n.data'
import { runLog, runLogName, stoppedText } from './runLog'

const t = (key: keyof typeof en, vars?: Record<string, string | number>) =>
  en[key].replace(/\{(\w+)\}/g, (all, name: string) => String(vars?.[name] ?? all))

// Built from local times, since the export writes the reader's own clock.
const at = (h: number, m: number, s: number) => new Date(2026, 10, 16, h, m, s).toISOString()

const finished = {
  Job: 'Photos',
  Started: at(20, 27, 0),
  Finished: at(20, 27, 31),
  Err: '',
}

describe('runLog', () => {
  it('heads the lines with the job, both times, the length and how it ended', () => {
    const text = runLog(
      finished,
      [
        { what: 'Copied to NAS', path: 'Camera/a.jpg', note: '' },
        { what: 'Deleted in NAS', path: 'Camera/old.jpg', note: '' },
      ],
      t,
      'en',
    )
    expect(text).toBe(
      [
        'Job: Photos',
        'Started: 2026-11-16 20:27:00',
        'Ended: 2026-11-16 20:27:31',
        'Run time: 31 s',
        'Outcome: Completed',
        '',
        'Copied to NAS\tCamera/a.jpg',
        'Deleted in NAS\tCamera/old.jpg',
        '',
      ].join('\n'),
    )
  })

  it('says a run is still going in place of its end, length and outcome', () => {
    const text = runLog(
      { ...finished, Finished: '0001-01-01T00:00:00Z', Running: true },
      [{ what: 'Copied to NAS', path: 'Camera/a.jpg', note: '' }],
      t,
      'en',
    )
    expect(text.split('\n').slice(0, 4)).toEqual(['Job: Photos', 'Started: 2026-11-16 20:27:00', 'Ended: Running', ''])
  })

  it('puts an entry error after its path', () => {
    const text = runLog(finished, [{ what: 'Upload failed', path: 'Camera/b.jpg', note: 'permission denied' }], t, 'en')
    expect(text).toContain('\nUpload failed\tCamera/b.jpg\tpermission denied\n')
  })

  it('gives a failed run its failure as the outcome', () => {
    const text = runLog({ ...finished, Err: 'the right side is full' }, [], t, 'en')
    expect(text).toContain('\nOutcome: The engine reported: the right side is full\n')
    expect(text).not.toContain('nothing to do')
  })

  it('gives a stopped run its own outcome', () => {
    const text = runLog({ ...finished, Stopped: true }, [], t, 'en')
    expect(text).toContain('\nOutcome: Stopped before it finished.\n')
  })

  it('says so when a finished run found nothing to do', () => {
    expect(runLog(finished, [], t, 'en').endsWith('\n\nThis run found nothing to do.\n')).toBe(true)
  })

  it('keeps the lines about the run in their place among the files', () => {
    const text = runLog(
      finished,
      [
        { what: 'Listing', path: '', note: 'Files on the left: 2, listed in 0.1 s.', run: true },
        { what: 'Comparison', path: 'Camera/film.mp4', note: 'Read to its end for a checksum in 4 s.', run: true },
        { what: 'Copied to NAS', path: 'Camera/a.jpg', note: '' },
      ],
      t,
      'en',
    )
    expect(text).toContain(
      '\n\nListing\t\tFiles on the left: 2, listed in 0.1 s.\nComparison\tCamera/film.mp4\tRead to its end for a checksum in 4 s.\nCopied to NAS\tCamera/a.jpg\n',
    )
    expect(text).not.toContain('nothing to do')
  })

  it('still says a run found nothing to do when it only read both sides', () => {
    const text = runLog(finished, [{ what: 'Listing', path: '', note: 'Files on the left: 0, listed in 0 s.', run: true }], t, 'en')
    expect(text.endsWith('\nListing\t\tFiles on the left: 0, listed in 0 s.\nThis run found nothing to do.\n')).toBe(true)
  })
})

describe('runLogName', () => {
  it('names the file after the job and the start', () => {
    expect(runLogName(finished)).toBe('arrowloop-Photos-2026-11-16_202700.txt')
  })

  it('keeps only characters every file system takes', () => {
    expect(runLogName({ ...finished, Job: 'Fotos: Urlaub/Ägäis *2*' })).toBe(
      'arrowloop-Fotos-Urlaub-Ägäis-2-2026-11-16_202700.txt',
    )
  })
})

describe('stoppedText', () => {
  it('names what stopped the run', () => {
    expect(stoppedText({ Stopped: true, StopReason: 'paused' }, t)).toBe(en['history.stopped.paused'])
    expect(stoppedText({ Stopped: true, StopReason: 'ending' }, t)).toBe(en['history.stopped.ending'])
  })

  it('keeps the plain sentence for a run recorded without a reason', () => {
    expect(stoppedText({ Stopped: true }, t)).toBe(en['history.stopped'])
    expect(stoppedText({ Stopped: true, StopReason: 'somethingNew' }, t)).toBe(en['history.stopped'])
  })

  it('puts the reason in the outcome of the saved log', () => {
    const text = runLog({ ...finished, Stopped: true, StopReason: 'byHand' }, [], t, 'en')
    expect(text).toContain(`Outcome: ${en['history.stopped.byHand']}`)
  })
})
