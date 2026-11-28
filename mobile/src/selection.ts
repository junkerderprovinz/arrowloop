import { contrastOn } from "@glimstone/core/contrast";

// GlimStone's selection (rule 3): a chosen row, tile, segment, chip or bar
// place is filled with the accent, its words and glyph in the fill's ink at
// weight 600, the pairing the main button uses, so it reads at 4.5:1 whatever
// accent is picked.

export interface Selection {
  /** The fill, the accent or a rainbow position's colour. */
  ground: string;
  /** The words, at weight 600. */
  ink: string;
  glyph: string;
  /** The fill as a style, lit under the glow light as the main button is. */
  fill: { backgroundColor: string; boxShadow?: string };
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * The light a filled accent sheds under the glow and stone light: a bright top
 * edge and a halo of 70% of the fill, GlimStone's `--elevation-accent` and
 * `--light-halo`. The other light levels shed none.
 */
export function accentLight(light: string, hue: string): string | undefined {
  if ((light !== "glow" && light !== "stone") || !HEX.test(hue)) return undefined;
  const n = parseInt(hue.slice(1), 16);
  return `inset 0 1px 0 0 rgba(255, 255, 255, 0.45), 0 0 16px -3px rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, 0.7)`;
}

/** The selection in `hue` under the `light` setting; `text` stays for a colour that is not a hex code. */
export function selectionOf(hue: string, light: string, text: string): Selection {
  if (!HEX.test(hue)) return { ground: "transparent", ink: text, glyph: text, fill: { backgroundColor: "transparent" } };
  const ink = contrastOn(hue);
  const boxShadow = accentLight(light, hue);
  return { ground: hue, ink, glyph: ink, fill: boxShadow ? { backgroundColor: hue, boxShadow } : { backgroundColor: hue } };
}
