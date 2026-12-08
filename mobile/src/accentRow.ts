/**
 * accentChoice says which swatch of the accent row a colour lights: one of the
 * fixed presets, or the own swatch at the end, which holds any colour mixed in
 * the picker. The system colour has a swatch of its own and lights neither.
 */
export function accentChoice(
  accent: string,
  presets: string[],
  system: string,
): { preset: number; mixed: string | undefined } {
  if (accent === system) return { preset: -1, mixed: undefined };
  const preset = presets.findIndex((hex) => hex.toUpperCase() === accent.toUpperCase());
  return { preset, mixed: preset >= 0 ? undefined : accent };
}
