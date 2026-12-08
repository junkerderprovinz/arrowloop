import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { de, en } from "../../web/src/lib/i18n.data.ts";
import { stepKey } from "../../web/src/lib/runStep.ts";
import { translator } from "./translate.ts";

test("the overview card says what its count counts once both sides are read", () => {
  const t = translator(en);
  assert.equal(t(stepKey(undefined)), "Working through the changes");
  assert.equal(t(stepKey("record")), "Noting files already the same on both sides");
  assert.equal(t(stepKey("copy")), "Copying files");
  assert.equal(t(stepKey("mkdir", true)), "Copying files");
});

test("the overview card says it in German too", () => {
  const t = translator(de);
  assert.equal(t(stepKey(undefined)), "Änderungen werden ausgeführt");
  assert.equal(t(stepKey("trash")), "Dateien werden entfernt");
  assert.equal(t(stepKey("conflict", true)), "Konflikte werden gelöst");
});

test("the overview card puts a line over its bar at every step, not only while reading", () => {
  const progress = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "progress.tsx"), "utf8");
  const card = /export function RunProgress[\s\S]*?\n}\n/.exec(progress)?.[0] ?? "";
  assert.match(card, /at\.stage \? stageLine\([^)]*\) : t\(stepKey\(at\.kind, at\.speed > 0\)\)/);
  assert.doesNotMatch(card, /at\.kind === "record"/);
});
