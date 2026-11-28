import { useLayout } from '@glimstone/react/engines'
import { useSyncExternalStore } from 'react'

import type { Layout } from './appearance'

/** `list` stands every instance's jobs under column heads, and is offered only once another instance is connected. */
export type JobView = 'cards' | 'compact' | 'list'

const isJobView = (v: unknown): v is JobView => v === 'cards' || v === 'compact' || v === 'list'

const CHOICE = 'arrowloop.jobView'
// This key also held the default, so only the views that never were one count
// as a choice.
const FORMER = 'arrowloop.jobs.view'

/** The view the layout brings while nobody has chosen one: cards with cards, the compact rows without. */
function layoutJobView(layout: Layout | string): JobView {
  return layout === 'flat' ? 'compact' : 'cards'
}

function readChoice(): string {
  try {
    const own = localStorage.getItem(CHOICE)
    if (own !== null) return own
    const former = localStorage.getItem(FORMER)
    return former === '"compact"' || former === '"list"' ? former : ''
  } catch {
    return ''
  }
}

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

/** The view somebody chose under Settings, Look, kept in this browser, or null to follow the layout. */
function storedJobView(raw: string): JobView | null {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null
    return isJobView(parsed) ? parsed : null
  } catch {
    return null
  }
}

function setJobView(next: JobView) {
  try {
    localStorage.setItem(CHOICE, JSON.stringify(next))
  } catch {
    // A full disk: the page goes on showing the layout's view.
  }
  for (const listener of listeners) listener()
}

/**
 * How the Jobs page draws the jobs. The list by instance is a choice only
 * while `byInstance` says there is a second instance to group by; until then
 * the page shows what the layout brings.
 */
export function useJobView(byInstance: boolean): [JobView, (next: JobView) => void] {
  const [layout] = useLayout()
  const chosen = storedJobView(useSyncExternalStore(subscribe, readChoice))
  const view = chosen === null || (chosen === 'list' && !byInstance) ? layoutJobView(layout) : chosen
  return [view, setJobView]
}
