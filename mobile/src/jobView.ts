import type { JobStatus } from "../../web/src/lib/jobList";
import type { TranslationKey } from "./i18n";
import type { JobView, Layout } from "./settings";

/**
 * Whether the job list may show every instance's jobs under column heads, a
 * section per instance. It only says more than the other views once there is
 * a second instance to set beside this one, so it waits for one that answers.
 */
export function listOffered(others: readonly { state: string }[] | null): boolean {
  return (others ?? []).some((other) => other.state === "ok");
}

/** The view a layout starts the job list in: the cards with cards, the compact rows without. */
export function layoutJobView(layout: Layout): JobView {
  return layout === "flat" ? "compact" : "cards";
}

/**
 * The view the job list shows: the one picked on the Look page, otherwise the
 * layout's, and the layout's too while the list by instance is not offered.
 */
export function shownJobView(picked: JobView | null, layout: Layout, offered: boolean): JobView {
  const view = picked ?? layoutJobView(layout);
  return view === "list" && !offered ? layoutJobView(layout) : view;
}

/**
 * The view somebody picked, out of a stored appearance. Older settings files
 * keep it as `jobView`, written with every change whether or not anybody
 * picked it, so there only the two views that take picking count.
 */
export function storedJobView(stored: { jobView?: unknown; pickedJobView?: unknown }): JobView | null {
  const views: unknown[] = ["cards", "compact", "list"];
  if ("pickedJobView" in stored) return views.includes(stored.pickedJobView) ? (stored.pickedJobView as JobView) : null;
  return stored.jobView === "compact" || stored.jobView === "list" ? stored.jobView : null;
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
