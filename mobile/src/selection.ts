import { accentSelectShares, SELECT_SHARE } from "@glimstone/core/contrast";

// GlimStone's selection (rule 3): a chosen row, tile, segment or bar place is a
// tint of the accent with its words and glyph in the text colour, so the one
// filled accent left on a screen is the action it exists for.

export interface Selection {
  /** The colour the tint is made of. */
  hue: string;
  /** How much of `hue` the tint carries. */
  share: number;
  /** The tint, translucent so it reads on a card, in a groove and on the bar alike. */
  ground: string;
  /** The words, at weight 600. */
  ink: string;
  glyph: string;
  /** The tint laid on `base`, for a ground that has to be opaque. */
  over: (base: string) => string;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

function channels(hex: string): number[] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * The share of `hue` in a selection's tint: GlimStone's 36% on light and 30% on
 * dark, and where a picked colour would take the text under 4.5:1 there, the
 * largest share that still holds, from `accentSelectShares()`.
 */
export function selectShare(hue: string, scheme: "dark" | "light"): number {
  if (!HEX.test(hue)) return SELECT_SHARE[scheme];
  return accentSelectShares(hue)[scheme] ?? SELECT_SHARE[scheme];
}

/** The selection in `hue`, the accent or a rainbow position's colour, with `text` for its words. */
export function selectionOf(hue: string, scheme: "dark" | "light", text: string): Selection {
  if (!HEX.test(hue)) return { hue, share: 0, ground: "transparent", ink: text, glyph: text, over: (base) => base };
  const share = selectShare(hue, scheme);
  const [r, g, b] = channels(hue);
  const over = (base: string) => {
    if (!HEX.test(base)) return base;
    const from = channels(base);
    const to = [r!, g!, b!];
    return "#" + from.map((c, i) => Math.round(c + (to[i]! - c) * share).toString(16).padStart(2, "0")).join("");
  };
  return { hue, share, ground: `rgba(${r}, ${g}, ${b}, ${share})`, ink: text, glyph: text, over };
}
