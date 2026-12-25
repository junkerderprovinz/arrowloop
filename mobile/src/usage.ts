import { bytes } from "../../web/src/lib/bytes.ts";
import type { Usage } from "./api";
import type { T } from "./i18n";

/** How full a bar reads: the accent until three quarters, a warning then, and a failure from nine tenths. */
export type Fullness = "fine" | "filling" | "full";

export function fullness(done: number, total: number): Fullness {
  const share = total > 0 ? done / total : 0;
  return share >= 0.9 ? "full" : share >= 0.75 ? "filling" : "fine";
}

export interface UsageShown {
  /** One line, for an answer that holds only what is used or only the size. */
  line?: string;
  /** What is used and what is free, for either end of the bar. */
  split?: { used: string; free: string };
  meter?: { done: number; total: number; fullness: Fullness };
}

/**
 * Returns the line and bar a target's answer allows, or null when it gave no
 * figure: a bucket has none, a disk has all three.
 */
export function usageShown(usage: Usage, t: T, lang: string): UsageShown | null {
  if (!usage.supported) return null;
  const total = usage.total ?? 0;
  const free = usage.free;
  // Zero used is a real answer, hence `??`.
  const used = usage.used ?? (total > 0 && free !== undefined ? total - free : undefined);
  if (total <= 0) return used === undefined ? null : { line: t("targets.spaceUsed", { used: bytes(used, lang) }) };
  const done = used ?? 0;
  const meter = { done, total, fullness: fullness(done, total) };
  if (free === undefined && used === undefined) return { line: t("targets.spaceTotal", { total: bytes(total, lang) }), meter };
  return {
    split: {
      used: t("targets.spaceUsed", { used: bytes(done, lang) }),
      free: t("targets.spaceFree", { free: bytes(free ?? total - done, lang), total: bytes(total, lang) }),
    },
    meter,
  };
}
