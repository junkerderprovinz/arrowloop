import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { contrastRatio } from "@glimstone/core/contrast";
import { stoneOf } from "@glimstone/core/oklab";
import { ACCENTS } from "../../web/src/lib/appearance.ts";
import { RAMPS, type Ramp, type Step } from "./stone.ts";

const require = createRequire(import.meta.url);

interface Token {
  $value: string;
  $extensions?: { "org.glimstone"?: { dark?: string; modes?: { oled?: { dark?: string } } } };
}

function tokens(file: string): Record<string, Record<string, Token>> {
  return JSON.parse(readFileSync(require.resolve(`@glimstone/core/tokens/${file}`), "utf8"));
}

const colour = tokens("colour.tokens.json").colour!;
const hover = tokens("hover-tint.tokens.json")["hover-tint"]!.hover!;

/** A token's value on one look: light, dark, or dark under OLED. */
function on(token: Token, look: keyof typeof RAMPS): string {
  const own = token.$extensions?.["org.glimstone"];
  if (look === "light") return token.$value;
  if (look === "oled") return own?.modes?.oled?.dark ?? own!.dark!;
  return own!.dark!;
}

/** A stone step out of `oklch(from accent L min(calc(c * S), C) h)`, or the plain colour. */
function step(value: string): Step | string {
  const m = /^oklch\(from \{colour\.accent\} ([\d.]+) min\(calc\(c \* ([\d.]+)\), ([\d.]+)\) h\)$/.exec(value);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : value;
}

const NAMES: Record<Exclude<keyof Ramp, "hover">, string> = {
  background: "stone-ground",
  surface: "stone-surface",
  surface2: "stone-surface2",
  surface3: "stone-surface3",
  border: "stone-border",
  text: "stone-text",
  textSub: "stone-text-sub",
  textMuted: "stone-text-muted",
};

for (const look of ["light", "dark", "oled"] as const) {
  test(`the ${look} ramp takes GlimStone's steps`, () => {
    for (const [key, name] of Object.entries(NAMES)) {
      assert.deepEqual(RAMPS[look][key as keyof typeof NAMES], step(on(colour[name]!, look)), `${look} ${key}`);
    }
    const lightness = /^oklab\(from \{colour\.accent\} ([\d.]+) /.exec(on(hover, look))?.[1];
    assert.equal(RAMPS[look].hover, Number(lightness), `${look} hover`);
  });
}

test("under OLED a card stays a visible step off the black for every preset", () => {
  for (const { hex } of ACCENTS) {
    const card = stoneOf(hex, ...RAMPS.oled.surface);
    assert.ok(contrastRatio(card, "#000000") >= 1.2, `${hex}: ${contrastRatio(card, "#000000").toFixed(2)}`);
  }
});
