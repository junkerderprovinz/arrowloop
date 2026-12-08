import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SRC = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(SRC, "otherInstances.tsx"), "utf8");
const page = readFileSync(join(SRC, "screens", "Instances.tsx"), "utf8");

test("a failed read of the paired instances keeps the ones read before", () => {
  const hook = source.slice(source.indexOf("export function useOtherInstances("));
  const load = hook.slice(hook.indexOf("api.instances().then("), hook.indexOf("}, []);"));
  assert.doesNotMatch(load, /setInstances\(\[\]\)/);
  assert.match(load, /\(e: Error\) => setError\(e\.message\)/);
});

test("the instances page says why it has no answer rather than that nothing is paired", () => {
  assert.match(page, /reading=\{\(reason\) =>/);
  assert.match(page, /title=\{t\("history\.working"\)\} detail=\{reason \|\| undefined\}/);
});
