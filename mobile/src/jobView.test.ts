import assert from "node:assert/strict";
import { test } from "node:test";
import { listOffered, markTone, shownJobView } from "./jobView.ts";

test("the list by instance is offered only once another instance answers", () => {
  assert.equal(listOffered(null), false);
  assert.equal(listOffered([]), false);
  assert.equal(listOffered([{ state: "waiting" }, { state: "away" }]), false);
  assert.equal(listOffered([{ state: "away" }, { state: "ok" }]), true);
});

test("the chosen view shows, and the cards stand in for the list by instance while it is not offered", () => {
  assert.equal(shownJobView("cards", true), "cards");
  assert.equal(shownJobView("compact", false), "compact");
  assert.equal(shownJobView("list", true), "list");
  assert.equal(shownJobView("list", false), "cards");
});

test("a row's mark speaks in GlimStone's state hues", () => {
  assert.equal(markTone("running"), "accent");
  assert.equal(markTone("last"), "ok");
  assert.equal(markTone("failed"), "fail");
  for (const waits of ["held", "conflict", "warned", "empty"] as const) assert.equal(markTone(waits), "warn");
  for (const quiet of ["paused", "stopped", "never", "away"] as const) assert.equal(markTone(quiet), "neutral");
});
