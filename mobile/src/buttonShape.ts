import { BUTTON_FIT, type RowFit } from "./buttonFit.ts";

/** Android's minimum touch target, the height of every button. */
export const BUTTON_HEIGHT = 48;

/**
 * The box of a button, as wide as its words. One that shows its glyph alone is
 * a square of the same height as the buttons beside it, so a row of them reads
 * as one set, unless it is `snug`, where a narrow row shares its room. `wide`
 * lets a worded one grow along its row, which only the preview's answers do.
 */
export function buttonBox(o: { glyphAlone: boolean; snug?: boolean; wide?: boolean; fit?: RowFit }): {
  width?: number;
  paddingHorizontal: number;
  flexGrow?: number;
} {
  if (o.glyphAlone && !o.snug) return { width: BUTTON_HEIGHT, paddingHorizontal: 0 };
  return { paddingHorizontal: BUTTON_FIT[o.snug ? "tight" : (o.fit ?? "roomy")].pad, flexGrow: o.wide ? 1 : undefined };
}
