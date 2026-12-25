import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { speed } from "../../web/src/lib/speed.ts";

const SRC = dirname(fileURLToPath(import.meta.url));
const read = (file: string) => readFileSync(join(SRC, file), "utf8");

test("a speed reads in megabytes or megabits per second, as the settings say", () => {
  assert.match(speed(12_500_000, "en", "bytes"), /MB\/s$/);
  assert.match(speed(12_500_000, "en", "bits"), /Mbit\/s$/);
});

test("the unit is read with the language and kept in the engine's settings", () => {
  const i18n = read("i18n.tsx");
  assert.match(i18n, /const \{ language, speedUnit: unit \} = await api\.readSettings\(\)/);
  assert.match(i18n, /api\.writeSettings\(\{ speedUnit: unit \}\)/);
});

test("the choice stands right under the language, and a run's speed follows it", () => {
  const settings = read("screens/Settings.tsx");
  const language = settings.indexOf('nav.navigate("Language")');
  const unit = settings.indexOf("<ChoiceRow<SpeedUnit>");
  assert.ok(language > 0 && language < unit);
  assert.doesNotMatch(settings.slice(language, unit), /<(Toggle|ChoiceRow|Choice)\b/);
  assert.match(read("progress.tsx"), /perSecond\([^)]*speedUnit\)/);
});
