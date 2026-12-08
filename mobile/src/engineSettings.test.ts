import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SRC = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(SRC, "settings.ts"), "utf8");

test("a refused settings change says the engine's reason rather than its status code", () => {
  assert.doesNotMatch(source, /HTTP \$\{response\.status\}/);
  assert.match(source, /api\.writeSettings\(patch\)/);
});

test("a settings change that goes through takes away the last refusal", () => {
  const update = source.slice(source.indexOf("const update = useCallback("));
  assert.match(update, /await api\.writeSettings\(patch\);\s*setError\(""\);/);
});
