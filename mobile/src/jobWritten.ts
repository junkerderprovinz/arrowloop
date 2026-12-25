import type { JobConfig } from "./api";
import { stateFor } from "../../web/src/lib/jobCopy.data.ts";
import { networkWritten } from "../../web/src/lib/jobNetwork.ts";

/**
 * A job as the file gets it. A network setting that says no more than the
 * engine does by itself is left out, and a field the form does not show goes
 * through as it came. A new job gets a state database none of the `others` has.
 */
export function jobWritten(job: JobConfig, others: JobConfig[]): JobConfig {
  const name = job.name.trim();
  return { ...networkWritten(job), name, state: job.state?.trim() || stateFor(name, others) };
}
