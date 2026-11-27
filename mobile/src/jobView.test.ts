import assert from "node:assert/strict";
import { test } from "node:test";
import { listOffered, markTone, shownJobView, storedJobView } from "./jobView.ts";

test("the list by instance is offered only once another instance answers", () => {
  assert.equal(listOffered(null), false);
  assert.equal(listOffered([]), false);
  assert.equal(listOffered([{ state: "waiting" }, { state: "away" }]), false);
  assert.equal(listOffered([{ state: "away" }, { state: "ok" }]), true);
});

test("without a pick the job list starts as the layout says", () => {
  assert.equal(shownJobView(null, "cards", true), "cards");
  assert.equal(shownJobView(null, "flat", true), "compact");
});

test("a picked view wins over the layout's", () => {
  assert.equal(shownJobView("cards", "flat", false), "cards");
  assert.equal(shownJobView("compact", "cards", false), "compact");
  assert.equal(shownJobView("list", "cards", true), "list");
});

test("the layout's view stands in for the list by instance while it is not offered", () => {
  assert.equal(shownJobView("list", "cards", false), "cards");
  assert.equal(shownJobView("list", "flat", false), "compact");
});

test("an older stored view counts as picked only where it took picking", () => {
  assert.equal(storedJobView({ jobView: "cards" }), null);
  assert.equal(storedJobView({ jobView: "compact" }), "compact");
  assert.equal(storedJobView({ jobView: "list" }), "list");
  assert.equal(storedJobView({}), null);
});

test("a stored pick is kept, cards included", () => {
  assert.equal(storedJobView({ pickedJobView: "cards" }), "cards");
  assert.equal(storedJobView({ pickedJobView: null, jobView: "compact" }), null);
  assert.equal(storedJobView({ pickedJobView: "tiles" }), null);
});

test("a row's mark speaks in GlimStone's state hues", () => {
  assert.equal(markTone("running"), "accent");
  assert.equal(markTone("last"), "ok");
  assert.equal(markTone("failed"), "fail");
  for (const waits of ["held", "conflict", "warned", "empty"] as const) assert.equal(markTone(waits), "warn");
  for (const quiet of ["paused", "stopped", "never", "away"] as const) assert.equal(markTone(quiet), "neutral");
});
