import { CRYPTO_MARKS } from "@glimstone/core/cryptoMarks";

const MARKS: Record<string, { svg: string; tile?: string; ink?: string } | undefined> = CRYPTO_MARKS;

const MARK_INK = /var\(--mark-ink, (?:light-dark\((#[0-9a-fA-F]{6}), (#[0-9a-fA-F]{6})\)|(#[0-9a-fA-F]{6}))\)/g;

/**
 * GlimStone's mark for a coin as plain SVG, or undefined for a coin it has none
 * for. react-native-svg cannot resolve custom properties or `light-dark()`, so
 * the colour is written in: the brand's own for the scheme, or `ink` where the
 * tile is chosen or lit.
 */
export function coinMarkXml(coin: string, scheme: "dark" | "light", ink?: string): string | undefined {
  const mark = MARKS[coin];
  if (!mark) return undefined;
  return mark.svg.replace(MARK_INK, (_, light: string, dark: string, own: string) =>
    ink ?? own ?? (scheme === "dark" ? dark : light),
  );
}

/** The colours GlimStone's coin list lights a coin's tile up in, so the lit tile matches its mark. */
export function coinTile(coin: string): { color: string; ink: string } | undefined {
  const mark = MARKS[coin];
  return mark?.tile && mark.ink ? { color: mark.tile, ink: mark.ink } : undefined;
}
