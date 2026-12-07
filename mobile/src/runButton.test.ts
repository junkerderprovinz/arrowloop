import assert from "node:assert/strict";
import { test } from "node:test";
import { runButtonOff } from "./runButton.ts";

test("a paused job is not started from its button", () => {
  assert.equal(runButtonOff({ disabled: true, running: false }), true);
});

test("a paused job's running run can always be cancelled", () => {
  assert.equal(runButtonOff({ disabled: true, running: true }), false);
});

test("a job that is not paused can be started and cancelled", () => {
  assert.equal(runButtonOff({ running: false }), false);
  assert.equal(runButtonOff({ running: true }), false);
});
