import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SRC = dirname(fileURLToPath(import.meta.url));
const screen = readFileSync(join(SRC, "screens", "JobEdit.tsx"), "utf8");
const actions = screen.slice(screen.indexOf("The control that goes ahead sits on the right"), screen.indexOf("function SideGroup("));

test("a saved job ends with Delete and Save beside it, Save on the right", () => {
  const remove = actions.indexOf('labelKey="action.delete"');
  const save = actions.indexOf('labelKey="edit.save"');
  assert.ok(remove >= 0, "Delete stands at the bottom");
  assert.ok(save > remove, "Save stands right of Delete");
  assert.match(actions, /editing \?/);
});

test("a new job still ends with Cancel and Save", () => {
  assert.match(actions, /labelKey="confirm\.cancel"/);
});
