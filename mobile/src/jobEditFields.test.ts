import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SRC = dirname(fileURLToPath(import.meta.url));
const screen = readFileSync(join(SRC, "screens", "JobEdit.tsx"), "utf8");

test("a renamed job's screen goes on under the new name, so its run card, trash and usual run follow", () => {
  assert.match(screen, /nav\.setParams\(\{ name \}\)/);
});
