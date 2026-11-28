import assert from "node:assert/strict";
import { test } from "node:test";
import { jobMenu } from "./jobMenu.ts";

const t = (key: string) => key;
const ids = (where: "list" | "page", disabled = false) => jobMenu(t, { disabled }, ["NAS", "Phone"], where).map((entry) => entry.id);

test("the list's More holds everything but Run now, Delete last", () => {
  assert.deepEqual(ids("list"), ["hold", "open", "edit", "duplicate", "preview", "check", "trashLeft", "trashRight", "delete"]);
});

test("on the job's own page More leaves out Open and Edit and keeps the rest", () => {
  assert.deepEqual(ids("page"), ["hold", "duplicate", "preview", "check", "trashLeft", "trashRight", "delete"]);
});

test("a held job offers Resume where a running one offers Pause", () => {
  const first = (disabled: boolean) => jobMenu(t, { disabled }, ["NAS", "Phone"], "page")[0]!;
  assert.deepEqual(first(false), { id: "hold", label: "jobs.pause", glyph: "IconPause" });
  assert.deepEqual(first(true), { id: "hold", label: "jobs.resume", glyph: "IconPlay" });
});

test("each trash entry names its side", () => {
  const entries = jobMenu(t, {}, ["NAS", "Phone"], "page");
  assert.equal(entries.find((entry) => entry.id === "trashLeft")?.label, "nav.trash · NAS");
  assert.equal(entries.find((entry) => entry.id === "trashRight")?.label, "nav.trash · Phone");
});

test("Run now is never in the menu", () => {
  for (const where of ["list", "page"] as const) {
    assert.ok(!jobMenu(t, {}, ["a", "b"], where).some((entry) => entry.label === "jobs.runNow" || entry.label === "jobs.cancelRun"));
  }
});
