/**
 * Whether a job's Run now button is off. A paused job is not started from it,
 * but a run it is in, started from the list or from another instance, can
 * always be cancelled.
 */
export function runButtonOff(job: { disabled?: boolean; running?: boolean }): boolean {
  return Boolean(job.disabled) && !job.running;
}
