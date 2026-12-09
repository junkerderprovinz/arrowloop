import type { RunEvent } from "./api";

/** How far a preview has read, as its last "previewing" event said. */
export interface Reading {
  stage?: RunEvent["stage"];
  side?: string;
  done: number;
  total: number;
  guess?: boolean;
  /** The file a comparison is on. */
  comparing?: string;
}

/**
 * What the preview of job has read once event is heard. Another job's events
 * and the job's runs leave was as it is.
 */
export function readingAfter(was: Reading | undefined, job: string, event: RunEvent): Reading | undefined {
  if (event.job !== job) return was;
  if (event.phase === "previewed") return undefined;
  if (event.phase !== "previewing") return was;
  return {
    stage: event.stage,
    side: event.side,
    done: event.done ?? 0,
    total: event.total ?? 0,
    guess: event.guess,
    comparing: event.stage === "compare" ? event.path : undefined,
  };
}
