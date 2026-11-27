import { statusSummaryView, type StatusSummaryTone, type StatusSummaryView } from "@glimstone/core/statusSummary";
import type { Headline } from "../../web/src/lib/overviewHead";
import type { TranslationKey } from "./i18n";

/** Where a need is taken care of: a tab of the bar, or a screen of the overview's own stack. */
export type NeedPlace = { tab: "JobsTab" | "ConflictsTab" } | { screen: "Anomalies" };

/**
 * The top of the overview as GlimStone's status summary has it: the tone of
 * its one sentence and only the counts that want something, each with the
 * button that opens where it is taken care of. A failed run is red and
 * outweighs what merely waits; with nothing waiting one calm line is left.
 */
export function overviewSummary(
  {
    headline,
    failing,
    conflicts,
    findings,
  }: {
    headline: Headline;
    /** Jobs whose newest run failed. */
    failing: number;
    conflicts: number;
    /** The findings that wait for a look, zero while the notes are switched off. */
    findings: number;
  },
  t: (key: TranslationKey) => string,
  go: (place: NeedPlace) => void,
): StatusSummaryView<string> {
  const tone: StatusSummaryTone = headline === "needs" ? (failing > 0 ? "fail" : "warn") : "ok";
  const open = (place: NeedPlace, key: TranslationKey) => ({ label: t(key), labelKey: key, onClick: () => go(place) });
  return statusSummaryView<string>(tone, [
    { count: failing, label: t("status.failed"), tone: "fail", action: open({ tab: "JobsTab" }, "overview.need.show") },
    { count: conflicts, label: t("nav.conflicts"), action: open({ tab: "ConflictsTab" }, "overview.need.resolve") },
    { count: findings, label: t("nav.anomalies"), action: open({ screen: "Anomalies" }, "overview.need.review") },
  ]);
}
