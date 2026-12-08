import assert from "node:assert/strict";
import { test } from "node:test";

import { accentChoice } from "./accentRow.ts";

const PRESETS = ["#FFC21A", "#3B82F6", "#22C55E"];
const SYSTEM = "system";

test("a preset's colour lights that preset and leaves the own swatch empty", () => {
  assert.deepEqual(accentChoice("#3b82f6", PRESETS, SYSTEM), { preset: 1, mixed: undefined });
});

test("a colour no preset holds lands on the own swatch at the end", () => {
  assert.deepEqual(accentChoice("#123456", PRESETS, SYSTEM), { preset: -1, mixed: "#123456" });
});

test("the system colour lights neither a preset nor the own swatch", () => {
  assert.deepEqual(accentChoice(SYSTEM, PRESETS, SYSTEM), { preset: -1, mixed: undefined });
});
