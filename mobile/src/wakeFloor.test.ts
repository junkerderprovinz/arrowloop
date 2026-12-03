import assert from "node:assert/strict";
import { test } from "node:test";
import { wakesLater } from "./wakeFloor.ts";

test("a run every few minutes waits for the phone's next wake-up", () => {
  assert.equal(wakesLater(1, "minute"), true);
  assert.equal(wakesLater(14, "minute"), true);
});

test("fifteen minutes and more run on time", () => {
  assert.equal(wakesLater(15, "minute"), false);
  assert.equal(wakesLater(30, "minute"), false);
  assert.equal(wakesLater(1, "hour"), false);
  assert.equal(wakesLater(1, "day"), false);
});
