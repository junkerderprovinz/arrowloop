import { accentSelectInks } from "@glimstone/core/contrast";
import { darkenTo, lightenTo, SELECT_INK_LIGHTNESS } from "@glimstone/core/oklab";

// GlimStone's selection (rule 3): a chosen row, tile, segment or bar place is a
// light tint of the accent with its words in the accent's deeper ink, so the
// one filled accent left on a screen is the action it exists for.

/** The accent's share in a selection's tint, `--accent-select`, which is `--accent-soft`. */
export const SELECT_SHARE = 0.14;

export interface Selection {
  /** The colour the tint is made of, for a ground that has to be opaque. */
  hue: string;
  /** The tint, translucent so it reads on a card, in a groove and on the bar alike. */
  ground: string;
  /** The words, at weight 600. */
  ink: string;
  glyph: string;
}

/**
 * `--accent-select-ink`: the accent on the selection's lightness step, and
 * where a picked or a system colour would still fall short of 4.5:1 on the
 * tint, pushed on by GlimStone's `accentSelectInks()`.
 */
export function selectInk(hex: string, scheme: "dark" | "light"): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  const pushed = accentSelectInks(hex)[scheme];
  if (pushed) return pushed;
  return scheme === "light" ? darkenTo(hex, SELECT_INK_LIGHTNESS.light) : lightenTo(hex, SELECT_INK_LIGHTNESS.dark);
}

function tint(hex: string): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return "transparent";
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${SELECT_SHARE})`;
}

/**
 * The selection in `accent`, or under the rainbow in a position's `hue`, whose
 * words then stay in the text colour and whose glyph alone takes the hue, as
 * tokens.css does for `.glim-hue`. `hueInk` is that hue as an ink.
 */
export function selectionOf(
  accent: string,
  scheme: "dark" | "light",
  rainbow?: { hue: string; hueInk: string; text: string },
): Selection {
  if (rainbow) return { hue: rainbow.hue, ground: tint(rainbow.hue), ink: rainbow.text, glyph: rainbow.hueInk };
  const ink = selectInk(accent, scheme);
  return { hue: accent, ground: tint(accent), ink, glyph: ink };
}
