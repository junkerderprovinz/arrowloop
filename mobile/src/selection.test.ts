import assert from "node:assert/strict";
import { test } from "node:test";
import { contrastRatio, STONE } from "@glimstone/core/contrast";
import { stoneOf } from "@glimstone/core/oklab";
import { ACCENTS } from "../../web/src/lib/appearance.ts";
import { SELECT_SHARE, selectInk, selectionOf } from "./selection.ts";

/** `share` of `over` laid on `base`, as the translucent tint lands on the screen. */
function laid(base: string, over: string, share: number): string {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const a = rgb(base);
  const b = rgb(over);
  return "#" + a.map((c, i) => Math.round(c + (b[i]! - c) * share).toString(16).padStart(2, "0")).join("");
}

// The deepest grounds a selection lies on: a chip's surface2 on light and the
// groove's surface3 on dark, which the bar, the cards and the phone's own
// groove all stay clear of.
const tightest = (hex: string, scheme: "dark" | "light") =>
  laid(stoneOf(hex, ...(scheme === "light" ? STONE.lightSurface2 : STONE.darkSurface3)), hex, SELECT_SHARE);

const picked = [
  "#ffffff",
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

test("a chosen thing's words read at 4.5:1 on its tint for every preset and every picked colour", () => {
  for (const hex of [...ACCENTS.map((a) => a.hex), ...picked]) {
    for (const scheme of ["light", "dark"] as const) {
      const ratio = contrastRatio(selectInk(hex, scheme), tightest(hex, scheme));
      assert.ok(ratio >= 4.5, `${hex} on ${scheme}: ${ratio.toFixed(2)}`);
    }
  }
});

test("the tint is a light wash of the accent, not its fill", () => {
  const chosen = selectionOf("#fcc419", "light");
  assert.equal(chosen.ground, `rgba(252, 196, 25, ${SELECT_SHARE})`);
  assert.equal(chosen.ink, chosen.glyph);
  assert.notEqual(chosen.ink.toLowerCase(), "#fcc419");
});

test("under the rainbow the words keep the text colour and the glyph takes the hue", () => {
  const chosen = selectionOf("#fcc419", "light", { hue: "#0f62fe", hueInk: "#0043ce", text: "#161616" });
  assert.equal(chosen.ground, `rgba(15, 98, 254, ${SELECT_SHARE})`);
  assert.equal(chosen.ink, "#161616");
  assert.equal(chosen.glyph, "#0043ce");
});

test("a colour that is not a hex code leaves the selection untinted", () => {
  assert.equal(selectionOf("accent", "dark").ground, "transparent");
});
