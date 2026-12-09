import assert from "node:assert/strict";
import { test } from "node:test";
import { readingAfter } from "./previewReading.ts";

test("a preview's reading shows the stage, the side and the counts it sent", () => {
  const got = readingAfter(undefined, "Photos", { job: "Photos", phase: "previewing", stage: "list", side: "right", done: 40, total: 100, guess: true });
  assert.deepEqual(got, { stage: "list", side: "right", done: 40, total: 100, guess: true, comparing: undefined });
});

test("the file being compared is named, and a listed path is not", () => {
  const comparing = readingAfter(undefined, "Photos", { job: "Photos", phase: "previewing", stage: "compare", done: 3, total: 9, path: "a.jpg" });
  assert.equal(comparing?.comparing, "a.jpg");
  const listing = readingAfter(undefined, "Photos", { job: "Photos", phase: "previewing", stage: "list", done: 3, path: "b.jpg" });
  assert.equal(listing?.comparing, undefined);
});

test("the preview's start counts nothing yet", () => {
  assert.deepEqual(readingAfter(undefined, "Photos", { job: "Photos", phase: "previewing" }), { stage: undefined, side: undefined, done: 0, total: 0, guess: undefined, comparing: undefined });
});

test("another job's preview and the job's own runs leave the reading alone", () => {
  const was = { done: 5, total: 0, stage: "list" as const };
  assert.equal(readingAfter(was, "Photos", { job: "Music", phase: "previewing", stage: "compare", done: 1 }), was);
  assert.equal(readingAfter(was, "Photos", { job: "Photos", phase: "progress", stage: "compare", done: 1 }), was);
});

test("the reading is gone once the preview has ended", () => {
  assert.equal(readingAfter({ done: 5, total: 9 }, "Photos", { job: "Photos", phase: "previewed" }), undefined);
});
