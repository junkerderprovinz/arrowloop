import { describe, expect, it } from 'vitest'

import { en, type Translate } from './i18n.data'
import { NoAnswer, pickTrouble, silentTarget, targetId, unreachedLine, unreachedTarget, withPatience } from './outOfReach'
import { learnTargets } from './targetLabels'

const t: Translate = (key, vars) =>
  Object.entries(vars ?? {}).reduce<string>((s, [k, v]) => s.replace(`{${k}}`, String(v)), en[key])

describe('the target of a side', () => {
  it('is the name before the colon', () => {
    expect(targetId('nas:photos/2026')).toBe('nas')
    expect(targetId('nas:')).toBe('nas')
  })

  it('is none for a folder on this machine, a drive or a connection string', () => {
    expect(targetId('/home/me/photos')).toBeUndefined()
    expect(targetId('C:/Users/me')).toBeUndefined()
    expect(targetId('volume:abcd/photos')).toBeUndefined()
    expect(targetId(':sftp,host=nas:')).toBeUndefined()
    expect(targetId('')).toBeUndefined()
  })
})

describe('the target a failed run could not reach', () => {
  const unreachable = (side?: 'left' | 'right') => ({
    Err: 'no answer within 30s',
    Failure: { code: 'unreachable', params: side ? { side } : undefined },
  })

  it('is the target on the side the engine named', () => {
    expect(unreachedTarget(unreachable('right'), '/photos', 'nas:backup')).toBe('nas')
    expect(unreachedTarget(unreachable('left'), 'cloud:a', 'nas:b')).toBe('cloud')
  })

  it('is the one target among the sides when the engine named none', () => {
    expect(unreachedTarget(unreachable(), '/photos', 'nas:backup')).toBe('nas')
  })

  it('is none when two targets could be meant', () => {
    expect(unreachedTarget(unreachable(), 'cloud:a', 'nas:b')).toBeUndefined()
  })

  it('is none for a run that failed for another reason or did not fail', () => {
    expect(unreachedTarget({ Err: 'denied', Failure: { code: 'permissionDenied' } }, '/a', 'nas:b')).toBeUndefined()
    expect(unreachedTarget({ Err: '' }, '/a', 'nas:b')).toBeUndefined()
    expect(unreachedTarget(undefined, '/a', 'nas:b')).toBeUndefined()
  })
})

describe('the wait for a listing', () => {
  it('passes the answer on when it comes in time', async () => {
    await expect(withPatience(Promise.resolve('listed'), 50)).resolves.toBe('listed')
  })

  it('ends in no answer once the time is up', async () => {
    await expect(withPatience(new Promise(() => {}), 10)).rejects.toBeInstanceOf(NoAnswer)
  })
})

describe('the target that did not answer a listing', () => {
  it('is the target when the wait ran out', () => {
    expect(silentTarget('nas:photos', new NoAnswer())).toBe('nas')
  })

  it('is the target when the engine says it could not be reached', () => {
    expect(silentTarget('nas:', { message: 'cannot read nas:', failure: { code: 'unreachable' } })).toBe('nas')
  })

  it('is none for another refusal or a folder on this machine', () => {
    expect(silentTarget('nas:photos', { message: 'denied', failure: { code: 'permissionDenied' } })).toBeUndefined()
    expect(silentTarget('/home/me', new NoAnswer())).toBeUndefined()
  })
})

describe('the sentence for a job whose target did not answer', () => {
  it('names the target by its label', () => {
    learnTargets([{ name: 'nas', label: 'Home NAS' }])
    const run = { Err: 'no answer within 30s', Failure: { code: 'unreachable', params: { side: 'right' } } }
    expect(unreachedLine(run, '/photos', 'nas:photos', t)).toBe(en['job.unreached'].replace('{target}', 'Home NAS'))
    learnTargets([])
  })

  it('is none when no target can be named', () => {
    expect(unreachedLine({ Err: 'boom' }, '/photos', 'nas:photos', t)).toBeUndefined()
  })
})

describe('what the picker says when a folder cannot be listed', () => {
  const sshAgent = {
    message: "cannot read deadnas: couldn't connect to ssh-agent: SSH agent requested but SSH_AUTH_SOCK not-specified",
    failure: { code: 'noCredentials' },
  }

  it('asks for a password or a key on a target that has neither, by its name', () => {
    learnTargets([{ name: 'eb7ff8a8837b', label: 'deadnas' }])
    const said = pickTrouble('eb7ff8a8837b:Photos', sshAgent, t)
    expect(said).toBe(t('pick.noCredentials', { target: 'deadnas' }))
    expect(said).not.toMatch(/eb7ff8a8837b|ssh-agent/)
    learnTargets([])
  })

  it("keeps the engine's words for a failure it has no sentence for", () => {
    expect(pickTrouble('/srv/photos', new Error('cannot read /srv/photos: input/output error'), t)).toBe(
      'cannot read /srv/photos: input/output error',
    )
  })
})
