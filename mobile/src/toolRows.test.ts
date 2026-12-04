import assert from "node:assert/strict";
import { test } from "node:test";
import { toolRows } from "./toolRows.ts";

const hints = { rclone: "info.rcloneHint", age: "info.ageHint" };

test("the engine's rclone and age each get a row with what they are", () => {
  const rows = toolRows({ rclone: "v1.76.0", age: "v1.4.0" }, hints);
  assert.deepEqual(
    rows.map((r) => [r.name, r.version, r.hint, r.repoUrl]),
    [
      ["rclone", "v1.76.0", "info.rcloneHint", "https://github.com/rclone/rclone"],
      ["age", "v1.4.0", "info.ageHint", "https://github.com/FiloSottile/age"],
    ],
  );
});

test("an engine that names no age shows rclone alone", () => {
  assert.deepEqual(toolRows({ rclone: "v1.76.0" }, hints).map((r) => r.name), ["rclone"]);
});

test("nothing is listed before the engine has answered", () => {
  assert.deepEqual(toolRows(null, hints), []);
});
