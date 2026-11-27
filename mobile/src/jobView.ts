import type { JobStatus } from "../../web/src/lib/jobList";
import type { TranslationKey } from "./i18n";
import type { JobView } from "./settings";

/**
 * Whether the job list may show every instance's jobs under column heads, a
 * section per instance. It only says more than the other views once there is
 * a second instance to set beside this one, so it waits for one that answers.
 */
export function listOffered(others: readonly { state: string }[] | null): boolean {
  return (others ?? []).some((other) => other.state === "ok");
}

/** The view the job list shows: the one chosen, and the familiar cards while the list by instance is not offered. */
export function shownJobView(chosen: JobView, offered: boolean): JobView {
  return chosen === "list" && !offered ? "cards" : chosen;
}

export type MarkTone = "ok" | "accent" | "warn" | "fail" | "neutral";

/**
 * The colour of a row's status mark, by GlimStone's state hues: the accent for
 * a run, green for done, orange for what waits on somebody, red for a failure
 * and the neutral tone for waiting or paused.
 */
export function markTone(status: JobStatus): MarkTone {
  switch (status) {
    case "running":
      return "accent";
    case "failed":
      return "fail";
    case "held":
    case "conflict":
    case "warned":
    case "empty":
      return "warn";
    case "last":
      return "ok";
    default:
      return "neutral";
  }
}

/** The status a screen reader says for the mark, the words of the card view's badges. */
export const MARK_WORD: Record<Exclude<JobStatus, "last">, TranslationKey> = {
  running: "status.running",
  held: "anomaly.heldBadge",
  empty: "status.empty",
  away: "status.away",
  failed: "status.failed",
  conflict: "status.conflict",
  warned: "status.warned",
  paused: "status.paused",
  stopped: "status.stopped",
  never: "status.never",
};
