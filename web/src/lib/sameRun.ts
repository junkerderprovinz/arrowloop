type RunKey = { ID: number; Job: string; Started: string }

/**
 * Finds `run` in a fresh listing of the run log. A run still going has a
 * negative id that ends with it; its stored record has a new id, so it is
 * known by its job and start instead. Plain TypeScript, so the phone uses it
 * too.
 */
export function sameRun<R extends RunKey>(runs: R[], run: RunKey): R | undefined {
  return runs.find((r) => r.ID === run.ID || (run.ID < 0 && r.Job === run.Job && r.Started === run.Started))
}
