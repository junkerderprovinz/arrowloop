import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { contrastOn, contrastRatio } from "@glimstone/core/contrast";
import { ACCENTS, RAINBOW } from "../../web/src/lib/appearance.ts";
import { accentLight, selectionOf } from "./selection.ts";

const picked = ["#ffffff", "#fafafa", "#000000", "#777777", "#0000ff", "#ffff00", "#00ff00", "#00a3a3", "#ff00ff", "#d40000", "#33ccff", "#663399", "#ff8800"];

test("a chosen thing is filled with the accent, not a softer tint of it", () => {
  const chosen = selectionOf("#fcc419", "edge", "#161616");
  assert.equal(chosen.ground, "#fcc419");
  assert.deepEqual(chosen.fill, { backgroundColor: "#fcc419" });
});

test("its words and glyph take the fill's ink, as the main button's do", () => {
  for (const hex of ["#fcc419", "#0f62fe"]) {
    const chosen = selectionOf(hex, "off", "#161616");
    assert.equal(chosen.ink, contrastOn(hex));
    assert.equal(chosen.glyph, chosen.ink);
  }
});

test("the words read at 4.5:1 on the fill for every preset, rainbow position and picked colour", () => {
  for (const hex of [...ACCENTS.map((a) => a.hex), ...RAINBOW, ...picked]) {
    const chosen = selectionOf(hex, "off", "#161616");
    const ratio = contrastRatio(chosen.ink, chosen.ground);
    assert.ok(ratio >= 4.5, `${hex}: ${ratio.toFixed(2)}`);
  }
});

test("under the glow and stone light the fill sheds an edge and a halo of its colour", () => {
  for (const light of ["glow", "stone"]) {
    const shadow = selectionOf("#0f62fe", light, "#161616").fill.boxShadow ?? "";
    assert.match(shadow, /inset 0 1px 0 0 rgba\(255, 255, 255, 0\.45\)/);
    assert.match(shadow, /0 0 16px -3px rgba\(15, 98, 254, 0\.7\)/);
  }
});

test("the other light levels shed nothing", () => {
  for (const light of ["off", "edge"]) {
    assert.equal(accentLight(light, "#0f62fe"), undefined);
    assert.equal(selectionOf("#0f62fe", light, "#161616").fill.boxShadow, undefined);
  }
});

test("a colour that is not a hex code leaves the selection unfilled in the text colour", () => {
  const chosen = selectionOf("accent", "glow", "#f2f2f2");
  assert.equal(chosen.ground, "transparent");
  assert.equal(chosen.ink, "#f2f2f2");
});

const SRC = dirname(fileURLToPath(import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "glimstone" ? [] : sources(path);
    return entry.name.endsWith(".tsx") ? [path] : [];
  });
}

test("every selection takes its fill as a whole, light included", () => {
  const found: string[] = [];
  for (const file of [resolve(SRC, "..", "App.tsx"), ...sources(SRC)]) {
    for (const m of readFileSync(file, "utf8").matchAll(/backgroundColor: (?:on \? )?(?:chosen|selection\(\))\.ground/g)) {
      found.push(`${file.slice(SRC.length - 3)}: ${m[0]}`);
    }
  }
  assert.deepEqual(found, []);
});
