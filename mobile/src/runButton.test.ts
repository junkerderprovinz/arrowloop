import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runButtonOff } from "./runButton.ts";

const SRC = dirname(fileURLToPath(import.meta.url));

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

test("a job's own page and its rows in the list share the rule", () => {
  for (const file of ["screens/JobLive.tsx", "screens/Jobs.tsx", "otherInstances.tsx"]) {
    assert.match(readFileSync(join(SRC, file), "utf8"), /disabled=\{runButtonOff\(job\)\}/, file);
  }
});
