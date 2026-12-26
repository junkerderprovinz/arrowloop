// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from './api'
import { reauthClient, withPassword } from './signIn'

const stale = () => Object.assign(new ApiError('signInAgain', 403, 'signInAgain'), { askPassword: true })

const codeOf = (change: Promise<unknown>) => change.then(() => null, (e: ApiError) => e.code)

let stop = () => {}
afterEach(() => {
  stop()
  stop = () => {}
})

describe('a change that wants a fresh sign-in', () => {
  it('answers that the question was cancelled, so nobody words it as a refusal', async () => {
    stop = reauthClient.reauth.subscribe(() => {})
    const change = vi.fn().mockRejectedValue(stale())
    const answer = codeOf(withPassword(change))
    await vi.waitFor(() => expect(reauthClient.reauth.state().asking).toBe(true))
    reauthClient.reauth.cancel()
    expect(await answer).toBe('reauthCancelled')
    expect(change).toHaveBeenCalledTimes(1)
  })

  it('keeps its refusal while no window is there to ask', async () => {
    expect(await codeOf(withPassword(() => Promise.reject(stale())))).toBe('signInAgain')
  })
})
