import type { MotionLevel } from "./motionNative.ts";

/** Where a shaken control stands after each fifth of the shake, in points beside its place: tokens.css's `glim-shake`. */
export const SHAKE_STEPS = [-4, 4, -2, 2, 0] as const;

/** How long the whole shake takes per motion level, in ms: tokens.css's `--motion-shake-dur`. */
export const SHAKE_MS: Record<MotionLevel, number> = { off: 0, subtle: 220, wild: 360, storm: 520 };
