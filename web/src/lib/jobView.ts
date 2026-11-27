import { useRemembered } from './remember'

/** `list` stands every instance's jobs under column heads, and is offered only once another instance is connected. */
export type JobView = 'cards' | 'compact' | 'list'

const isJobView = (v: unknown): v is JobView => v === 'cards' || v === 'compact' || v === 'list'

/** How the Jobs page draws the jobs, chosen under Settings, Look and kept in this browser. */
export function useJobView(): [JobView, (next: JobView) => void] {
  return useRemembered<JobView>('arrowloop.jobs.view', 'cards', isJobView)
}
