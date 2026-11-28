/**
 * An empty state inside a card, GlimStone's compact one: the glyph's well and
 * the title close together in a block of one height, so every empty card on a
 * page stands as tall as the next. A line under the title grows it by its own
 * height.
 */
export const NESTED_EMPTY = { minHeight: 80, gap: 6, paddingVertical: 6 } as const;
