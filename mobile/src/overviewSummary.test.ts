import assert from "node:assert/strict";
import { test } from "node:test";
import { MARKS, TOAST_MARKS } from "@glimstone/core/marks";
import { overviewSummary, type NeedPlace } from "./overviewSummary.ts";

const t = (key: string) => key;

test("with nothing waiting one calm line is left, and no count of zero", () => {
  const view = overviewSummary({ headline: "allGood", failing: 0, conflicts: 0, findings: 0 }, t, () => {});
  assert.equal(view.tone, "ok");
  assert.equal(view.mark, MARKS.check);
  assert.deepEqual(view.needs, []);
});

test("only the counts that want something are listed, each with the button that takes care of it", () => {
  const view = overviewSummary({ headline: "needs", failing: 0, conflicts: 2, findings: 1 }, t, () => {});
  assert.equal(view.tone, "warn");
  assert.equal(view.mark, TOAST_MARKS.warn);
  assert.deepEqual(
    view.needs.map((n) => [n.count, n.label, n.tone, n.action.label]),
    [
      [2, "nav.conflicts", "warn", "overview.need.resolve"],
      [1, "nav.anomalies", "warn", "overview.need.review"],
    ],
  );
});

test("a failed run turns the sentence red and comes first", () => {
  const view = overviewSummary({ headline: "needs", failing: 1, conflicts: 3, findings: 0 }, t, () => {});
  assert.equal(view.tone, "fail");
  assert.equal(view.needs[0]?.label, "status.failed");
  assert.equal(view.needs[0]?.tone, "fail");
});

test("a warning is never rounded up to all good", () => {
  const view = overviewSummary({ headline: "running", failing: 0, conflicts: 1, findings: 0 }, t, () => {});
  assert.equal(view.tone, "warn");
});

test("each button opens the place its count is taken care of", () => {
  const went: NeedPlace[] = [];
  const view = overviewSummary({ headline: "needs", failing: 1, conflicts: 1, findings: 1 }, t, (place) => went.push(place));
  for (const need of view.needs) need.action.onClick();
  assert.deepEqual(went, [{ tab: "JobsTab" }, { tab: "ConflictsTab" }, { screen: "Anomalies" }]);
});
