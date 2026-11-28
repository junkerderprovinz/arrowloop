/** Android's minimum touch target, the height of every button. */
export const BUTTON_HEIGHT = 48;

/**
 * The box of a button. One that shows its glyph alone is a square of the same
 * height as the buttons beside it, so a row of them reads as one set, unless
 * it is `snug`, where a narrow row shares its room. `wide` lets a worded
 * button grow along its row.
 */
export function buttonBox(o: { glyphAlone: boolean; snug?: boolean; wide?: boolean }): {
  width?: number;
  paddingHorizontal: number;
  flexGrow: number;
} {
  if (o.glyphAlone && !o.snug) return { width: BUTTON_HEIGHT, paddingHorizontal: 0, flexGrow: 0 };
  return { paddingHorizontal: o.snug ? 8 : 16, flexGrow: o.wide === false ? 0 : 1 };
}
