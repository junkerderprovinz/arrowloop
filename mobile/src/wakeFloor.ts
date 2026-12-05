import type { EveryUnit } from "../../web/src/lib/schedule.data";

/** Android lets an app's periodic job run at most this often (Waker.kt). */
const WAKE_MINUTES = 15;

/** Reports whether a job set to run this often waits for the phone's next wake-up instead. */
export function wakesLater(count: number, unit: EveryUnit): boolean {
  return unit === "minute" && count < WAKE_MINUTES;
}
