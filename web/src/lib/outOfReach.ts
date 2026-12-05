// A target that does not answer, for the folder picker and the jobs on the web
// interface and the phone app alike.

import { errorText } from './errorText.ts'
import type { Failure } from './failure'
import type { Translate } from './i18n.data'
import { targetLabel } from './targetLabels.ts'

// Two characters at least before the colon, so a Windows drive letter stays a
// folder, and nothing before it for a connection string such as `:sftp,...:`.
const TARGET = /^([^:/\\]{2,}):/

/** The id of the target a side or folder lies on, or undefined for one elsewhere. */
export function targetId(path: string): string | undefined {
  const id = TARGET.exec(path)?.[1]
  return id === 'volume' ? undefined : id
}

/**
 * The target a failed run could not reach: the one on the side the engine
 * named, or the only target among the sides where it named none.
 */
export function unreachedTarget(
  run: { Err: string; Failure?: Failure | null } | undefined,
  left: string,
  right: string,
): string | undefined {
  if (!run?.Err || run.Failure?.code !== 'unreachable') return undefined
  const side = run.Failure.params?.side
  if (side === 'left') return targetId(left)
  if (side === 'right') return targetId(right)
  const ids = [left, right].map(targetId).filter((id) => id !== undefined)
  return ids.length === 1 ? ids[0] : undefined
}

/** What a job says when its last run could not reach a target it can name. */
export function unreachedLine(
  run: { Err: string; Failure?: Failure | null } | undefined,
  left: string,
  right: string,
  t: Translate,
): string | undefined {
  const id = unreachedTarget(run, left, right)
  return id === undefined ? undefined : t('job.unreached', { target: targetLabel(id) })
}

/**
 * How long the picker waits for a folder: the engine's own thirty seconds for a
 * target, and a margin for the way there.
 */
export const PICK_PATIENCE_MS = 40_000

/** The end of a wait that got no answer. */
export class NoAnswer extends Error {
  constructor() {
    super('no answer')
    this.name = 'NoAnswer'
  }
}

/** The answer of work, or NoAnswer once ms have passed without one. */
export function withPatience<T>(work: Promise<T>, ms = PICK_PATIENCE_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new NoAnswer()), ms)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}

/** The target that did not answer when listing path failed with e, or undefined for any other failure. */
export function silentTarget(path: string, e: unknown): string | undefined {
  const id = targetId(path)
  if (id === undefined) return undefined
  const failure = (e as { failure?: Failure } | null)?.failure
  return e instanceof NoAnswer || failure?.code === 'unreachable' ? id : undefined
}

/**
 * What the picker says when listing path failed with e for a reason other than
 * silence: what a target lacks where the engine named it, and the engine's own
 * words otherwise.
 */
export function pickTrouble(path: string, e: unknown, t: Translate): string {
  const id = targetId(path)
  const failure = (e as { failure?: Failure } | null)?.failure
  if (id !== undefined && failure?.code === 'noCredentials') return t('pick.noCredentials', { target: targetLabel(id) })
  return errorText(t, e)
}
