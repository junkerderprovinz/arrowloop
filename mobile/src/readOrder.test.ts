import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SRC = dirname(fileURLToPath(import.meta.url));
const read = (name: string) => readFileSync(join(SRC, "screens", name), "utf8");

/** The body of the hook or callback that starts at `start`, up to the blank line that ends it. */
function block(text: string, start: string): string {
  const at = text.indexOf(start);
  assert.ok(at >= 0, `${start} is there`);
  return text.slice(at, text.indexOf("\n\n", at));
}

test("the file log shows the answer to the newest search, not one that came back late", () => {
  const load = block(read("History.tsx"), "  const load = useCallback(async () => {\n    const current = ask();");
  assert.ok(load.indexOf("if (!current()) return;") < load.indexOf("setRows(got)"));
});

test("the last-run card shows a run with its own counts", () => {
  const reload = block(read("Overview.tsx"), "  const reload = useCallback(() => {");
  assert.match(reload, /const current = ask\(\);/);
  assert.ok(reload.indexOf("if (!current()) return;") < reload.indexOf("setTally("));
  assert.ok(reload.indexOf("setNewest(") > reload.indexOf("runSummary("), "the run is shown once its counts are there");
});
