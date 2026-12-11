import { failureLine, type Failure } from './failure.ts'
import type { Translate, TranslationKey } from './i18n.data'
import { runLength } from './runLength.ts'

// Only the fields read here, so the phone can share this file with its own Run type.
type LoggedRun = {
  Job: string
  Started: string
  Finished: string
  Err: string
  Failure?: Failure
  Running?: boolean
  Stopped?: boolean
  StopReason?: string
}

const STOPPED: Record<string, TranslationKey> = {
  byHand: 'history.stopped.byHand',
  paused: 'history.stopped.paused',
  removed: 'history.stopped.removed',
  ending: 'history.stopped.ending',
}

/** What a stopped run says about its end, with what stopped it where the engine recorded that. */
export function stoppedText(run: Pick<LoggedRun, 'Stopped' | 'StopReason'>, t: Translate): string {
  return t((run.StopReason && STOPPED[run.StopReason]) || 'history.stopped')
}

/** One entry of a run as the run window words it. `run` marks a line about the run itself rather than a file. */
export type LogLine = { what: string; path: string; note: string; run?: boolean }

// Codepoints rather than escapes: a tab mangled into a space still looks right
// but breaks the columns.
const TAB = String.fromCharCode(9)
const NEWLINE = String.fromCharCode(10)

const pad = (n: number) => String(n).padStart(2, '0')

/** A moment on the reader's clock, written the same in every language so a log reads anywhere. */
function stamp(iso: string, between = ' ', colon = ':'): string {
  const d = new Date(iso)
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  return day + between + [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad).join(colon)
}

/**
 * A run's window as plain text to copy, save or send: a head naming the job,
 * its times, length and outcome, then one tab-separated line for each thing
 * the run did or met, in order.
 */
export function runLog(run: LoggedRun, lines: LogLine[], t: Translate, lang: string): string {
  const head = [`${t('list.head.job')}: ${run.Job}`, `${t('history.started')}: ${stamp(run.Started)}`]
  if (run.Running) {
    head.push(`${t('history.ended')}: ${t('status.running')}`)
  } else {
    head.push(`${t('history.ended')}: ${stamp(run.Finished)}`)
    const length = runLength(run, t, lang)
    if (length) head.push(`${t('overview.duration')}: ${length}`)
    const outcome = run.Err
      ? failureLine(run.Err, run.Failure, t, lang)
      : run.Stopped
        ? stoppedText(run, t)
        : t('history.ok')
    head.push(`${t('history.outcome')}: ${outcome}`)
  }
  const body = lines.map((l) => (l.note ? [l.what, l.path, l.note] : [l.what, l.path]).join(TAB))
  if (lines.every((l) => l.run) && !run.Running && !run.Err && !run.Stopped) body.push(t('history.nothing'))
  return [...head, '', ...body].join(NEWLINE) + NEWLINE
}

/** A file name for a run's log, from the job and the start, in characters every file system takes. */
export function runLogName(run: Pick<LoggedRun, 'Job' | 'Started'>): string {
  const job = run.Job.replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '') || 'run'
  return `arrowloop-${job}-${stamp(run.Started, '_', '')}.txt`
}
