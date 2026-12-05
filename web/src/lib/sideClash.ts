// The two refusals of a job's sides that the forms say themselves, before the
// engine refuses them in English: both sides one place, and one side inside
// the other. internal/job/job.go is what actually refuses the job, so these
// answer only where they can be sure and leave the rest to it.

import type { TranslationKey } from './i18n.data'

type Sides = {
  left?: string
  right?: string
  exclude?: string[]
  include?: string[]
  excludeSets?: string[]
  includeSets?: string[]
}

/** A side the job cannot have, and the sentence that says why. */
export type SideClash = { spot: 'left' | 'right'; key: TranslationKey; vars?: Record<string, string> }

/** The first clash between the job's sides, or null. */
export function sideClash(job: Sides): SideClash | null {
  if (bothSidesOnePlace(job.left ?? '', job.right ?? '')) return { spot: 'right', key: 'edit.sameSides' }
  const nested = nestedSide(job)
  return nested ? { spot: nested.spot, key: 'edit.nestedSides', vars: { folder: nested.folder } } : null
}

/**
 * Reports whether both sides name the same place, as `sameSide` does before it
 * asks the disk. Trailing separators are ignored, and case is not folded,
 * since backends differ on it.
 */
export function bothSidesOnePlace(left: string, right: string): boolean {
  const trim = (s: string) => {
    let out = s.trim()
    // A lone separator is a real path, so it keeps its character.
    while (out.length > 1 && (out.endsWith('/') || out.endsWith('\\'))) out = out.slice(0, -1)
    return out
  }
  const a = trim(left)
  const b = trim(right)
  return a !== '' && a === b
}

/**
 * Finds a side that lies inside the other, and where. A pattern with a
 * wildcard, an inclusion or a shared list may keep the inner folder out, and
 * the engine decides those.
 */
export function nestedSide(job: Sides): { spot: 'left' | 'right'; folder: string } | null {
  const left = placeOf(job.left ?? '')
  const right = placeOf(job.right ?? '')
  if (!left || !right) return null
  const inRight = below(left, right)
  const inLeft = below(right, left)
  const found = inRight !== undefined ? { spot: 'right' as const, folder: inRight } : inLeft !== undefined ? { spot: 'left' as const, folder: inLeft } : null
  if (!found) return null
  if (job.include?.length || job.excludeSets?.length || job.includeSets?.length) return null
  const exclude = (job.exclude ?? []).map((p) => p.trim()).filter(Boolean)
  return exclude.some((p) => unsure(p) || keepsOut(p, found.folder)) ? null : found
}

/**
 * Where a side points: the top it starts from and the folders below it. A
 * folder on Windows is told apart without case, as Windows does, and a target
 * by its name. Anything else, such as a share's \\server path, is the engine's.
 */
type Place = { top: string; folders: string[]; fold: boolean }

function placeOf(side: string): Place | null {
  const path = side.trim()
  const split = (rest: string) => rest.split('/').filter(Boolean)
  if (path.startsWith('/')) return { top: '/', folders: split(path), fold: false }
  const drive = /^([A-Za-z]):[\\/]/.exec(path)
  if (drive) return { top: `${drive[1]!.toLowerCase()}:`, folders: split(path.slice(2).replaceAll('\\', '/')), fold: true }
  // Two letters at least, so a drive letter never passes for a target. A path
  // from the root and one from the home folder are two places on SFTP.
  const target = /^([^:/\\]{2,}):(.*)$/.exec(path)
  if (target) return { top: `${target[1]}:${target[2]!.startsWith('/') ? '/' : ''}`, folders: split(target[2]!), fold: false }
  return null
}

/** Where inner lies below outer, as a slash-separated path, or undefined. */
function below(outer: Place, inner: Place): string | undefined {
  if (outer.top !== inner.top || inner.folders.length <= outer.folders.length) return undefined
  const same = (a: string, b: string) => (outer.fold ? a.toLowerCase() === b.toLowerCase() : a === b)
  if (!outer.folders.every((name, i) => same(name, inner.folders[i]!))) return undefined
  return inner.folders.slice(outer.folders.length).join('/')
}

/** Whether a pattern may match more than its letters say, which only the engine works out. */
function unsure(pattern: string): boolean {
  const name = literal(pattern)
  return /[*?]/.test(name) || !name.replace(/^\/+/, '')
}

/** A pattern without the ending that makes it name a folder's whole contents. */
function literal(pattern: string): string {
  return pattern.replace(/\/\*\*$/, '').replace(/\/$/, '')
}

/**
 * Whether a pattern without wildcards hides the folder at rel or one above it.
 * A bare name, with or without a trailing slash, matches at any depth, and any
 * other slash ties it to the top, as in internal/filter.
 */
function keepsOut(pattern: string, rel: string): boolean {
  const name = literal(pattern)
  if (!pattern.startsWith('/') && !pattern.replace(/\/$/, '').includes('/')) return rel.split('/').includes(name)
  const rooted = name.replace(/^\/+/, '')
  return rel === rooted || rel.startsWith(`${rooted}/`)
}
