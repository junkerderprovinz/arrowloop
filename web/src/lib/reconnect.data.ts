// How long a run waits for a lost connection, as the editors on the web and
// the phone offer it. The engine refuses anything outside these limits.

/** The tries a job makes when it says nothing. */
export const RECONNECT_TRIES = 6

/** The longest pause between two tries when the job says nothing. */
export const RECONNECT_PAUSE = '1m'

export const MIN_RECONNECT_TRIES = 1
export const MAX_RECONNECT_TRIES = 100

/**
 * The tries a typed number asks for, held within the engine's limits, or
 * undefined while it holds no digit.
 */
export function reconnectTries(typed: string | number): number | undefined {
  const digits = String(typed).replace(/\D/g, '')
  if (digits === '') return undefined
  return Math.min(MAX_RECONNECT_TRIES, Math.max(MIN_RECONNECT_TRIES, Number(digits)))
}
