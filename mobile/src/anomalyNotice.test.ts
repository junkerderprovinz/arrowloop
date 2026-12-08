import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// The engine ships inside the app, so every kind of finding it makes reaches
// the notification, and one without its own branch would be told as another.

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

const kinds = [...read("internal/anomaly/anomaly.go").matchAll(/^\s*\w+\s+Kind\s*=\s*"(\w+)"/gm)].map((m) => m[1]);

const service = read("mobile/native/java/arrowloop/halleluja/design/EngineService.kt");
const foundSaid = service.slice(service.indexOf("internal fun foundSaid("));
const said = new Map(
  [...foundSaid.slice(0, foundSaid.indexOf("\n}")).matchAll(/"(\w+)"\s*->\s*R\.string\.(\w+)/g)].map((m) => [m[1], m[2]]),
);

const english = read("mobile/native/res/values/strings_engine.xml");

test("the engine's kinds of finding are all read", () => {
  assert.ok(kinds.includes("overdue") && kinds.includes("differs"), kinds.join(", "));
});

test("every kind of finding has its own words in the notification", () => {
  for (const kind of kinds) {
    assert.ok(said.has(kind), `${kind} has no wording of its own`);
  }
  assert.equal(new Set(said.values()).size, said.size, "two kinds share one wording");
});

test("sides that still differ are not told as an overdue job", () => {
  assert.ok(said.has("differs"), "differs falls through to another kind's words");
  assert.notEqual(said.get("differs"), said.get("overdue"));
});

test("every wording the notification uses exists", () => {
  for (const name of said.values()) {
    assert.match(english, new RegExp(`<string name="${name}">`), name);
  }
});
