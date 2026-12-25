import { sameDuration } from './duration.ts'

/** How long a run waits for a lost connection when the job says nothing. */
export const RECONNECT_FOR = '3m'

/** The wait as the job's file keeps it: a cleared one, or one as long as the engine's own, is left out. */
export function reconnectForWritten(typed: string): string | undefined {
  return typed === '' || sameDuration(typed, RECONNECT_FOR) ? undefined : typed
}
