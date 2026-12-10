/** The parts of the job form a refusal can point at. */
export type Spot = "name" | "left" | "right" | "schedule" | "quiet" | "modWindow" | "reconnect" | "exclude";

/** The parts under Advanced, which a refusal opens before it points there. */
export const ADVANCED_SPOTS: readonly Spot[] = ["quiet", "modWindow", "reconnect", "exclude"];

/**
 * The part of the form an engine refusal is about, read from what it names.
 * Most name a place, so the target side is where the rest is said.
 */
export function spotOf(message: string): Spot {
  if (/schedule|watch/i.test(message)) return "schedule";
  if (/quietPeriod/i.test(message)) return "quiet";
  if (/modWindow/i.test(message)) return "modWindow";
  if (/reconnect/i.test(message)) return "reconnect";
  if (/exclude/i.test(message)) return "exclude";
  if (/no name/i.test(message)) return "name";
  if (/\bleft\b/i.test(message)) return "left";
  return "right";
}

/**
 * A duration as typed into a job's own field. An empty one would leave the job
 * without its value and replace what is being typed with the engine's, so a
 * job that wants none says 0s.
 */
export function durationWritten(typed: string): string {
  return typed.trim() || "0s";
}
