import type { Config, JobConfig } from "./api";
import type { DeviceConditions } from "./engine";

/** The phone's own network switches, from before each job had its own. */
export type OldLimits = Pick<DeviceConditions, "onlyWifi" | "notMetered" | "notRoaming">;

/** The jobs with what the switches held for all of them, except where a job already answers for itself. */
export function withLimits(old: OldLimits, jobs: JobConfig[]): JobConfig[] {
  const limits: Partial<JobConfig> = {};
  if (old.onlyWifi || old.notMetered) limits.noMobile = true;
  if (old.notRoaming) limits.noRoaming = true;
  return jobs.map((job) => ({ ...limits, ...job }));
}

/**
 * Hands the phone's network switches over to its jobs. They go off only after
 * the jobs are saved, so a run never goes over a network nobody allowed, and a
 * failed save is tried again on the next start.
 */
export async function moveNetworkLimits(on: {
  limits: () => Promise<OldLimits>;
  clear: (off: OldLimits) => Promise<void>;
  config: () => Promise<Config>;
  writeConfig: (next: Config) => Promise<unknown>;
}): Promise<void> {
  const old = await on.limits();
  if (!old.onlyWifi && !old.notMetered && !old.notRoaming) return;
  const config = await on.config();
  if (config.jobs.length > 0) await on.writeConfig({ ...config, jobs: withLimits(old, config.jobs) });
  await on.clear({ onlyWifi: false, notMetered: false, notRoaming: false });
}
