import assert from "node:assert/strict";
import { test } from "node:test";
import { contrastRatio, SELECT_SHARE, STONE } from "@glimstone/core/contrast";
import { stoneOf } from "@glimstone/core/oklab";
import { ACCENTS, RAINBOW } from "../../web/src/lib/appearance.ts";
import { selectionOf, selectShare } from "./selection.ts";

// The deepest grounds a selection lies on: a chip's surface2 on light and the
// groove's surface3 on dark, with the text colour of the same stone.
const ground = (hex: string, scheme: "dark" | "light") => stoneOf(hex, ...(scheme === "light" ? STONE.lightSurface2 : STONE.darkSurface3));
const textOf = (hex: string, scheme: "dark" | "light") => stoneOf(hex, ...(scheme === "light" ? STONE.lightText : STONE.darkText));

const picked = [
  "#ffffff",
  "#fafafa",
  "#000000",
  "#777777",
  "#0000ff",
  "#ffff00",
  "#00ff00",
  "#00a3a3",
  "#ff00ff",
  "#d40000",
  "#33ccff",
  "#663399",
  "#ff8800",
];

test("a chosen thing's words keep 4.5:1 on its tint for every preset, rainbow position and picked colour", () => {
  for (const hex of [...ACCENTS.map((a) => a.hex), ...RAINBOW, ...picked]) {
    for (const scheme of ["light", "dark"] as const) {
      const text = textOf(hex, scheme);
      const chosen = selectionOf(hex, scheme, text);
      const ratio = contrastRatio(chosen.ink, chosen.over(ground(hex, scheme)));
      assert.ok(ratio >= 4.5, `${hex} on ${scheme}: ${ratio.toFixed(2)}`);
    }
  }
});

test("the words and the glyph stand in the text colour", () => {
  const chosen = selectionOf("#fcc419", "light", "#161616");
  assert.equal(chosen.ink, "#161616");
  assert.equal(chosen.glyph, "#161616");
});

test("the presets take GlimStone's shares, 36% on light and 30% on dark", () => {
  for (const { hex } of ACCENTS) {
    assert.equal(selectShare(hex, "light"), SELECT_SHARE.light, hex);
    assert.equal(selectShare(hex, "dark"), SELECT_SHARE.dark, hex);
  }
  assert.equal(selectionOf("#fcc419", "dark", "#f2f2f2").ground, `rgba(252, 196, 25, ${SELECT_SHARE.dark})`);
});

test("a near white on the dark ramp gets a smaller share", () => {
  assert.ok(selectShare("#fafafa", "dark") < SELECT_SHARE.dark);
});

test("the opaque tint lays the share of the hue on its base", () => {
  const chosen = selectionOf("#ff0000", "light", "#161616");
  const share = chosen.share;
  assert.equal(chosen.over("#ffffff"), "#" + ["ff", Math.round(255 * (1 - share)).toString(16), Math.round(255 * (1 - share)).toString(16)].join(""));
});

test("a colour that is not a hex code leaves the selection untinted", () => {
  const chosen = selectionOf("accent", "dark", "#f2f2f2");
  assert.equal(chosen.ground, "transparent");
  assert.equal(chosen.over("#123456"), "#123456");
});
