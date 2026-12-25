import assert from "node:assert/strict";
import { test } from "node:test";
import type { JobConfig } from "./api.ts";
import { jobWritten } from "./jobWritten.ts";

const photos: JobConfig = { name: "Photos", left: "/storage/emulated/0/DCIM", right: "nas:photos", state: "state/Photos.db" };

/** The job as the file has it, without the fields that say nothing. */
const inFile = (job: JobConfig) => JSON.parse(JSON.stringify(jobWritten(job, []))) as Record<string, unknown>;

test("an edited job keeps the letter case and the state file it came with, which the form does not show", () => {
  const job = { ...photos, foldCase: "on", state: "elsewhere/old.db" } as JobConfig;
  const written = inFile({ ...job, name: "Pictures" });
  assert.equal(written.foldCase, "on");
  assert.equal(written.state, "elsewhere/old.db");
});

test("a job without a state file gets one after its trimmed name, since the engine asks for one", () => {
  const written = inFile({ ...photos, name: " Photos ", state: "" });
  assert.equal(written.name, "Photos");
  assert.equal(written.state, "state/Photos.db");
});

test("a new job never shares its record with a renamed job, nor with one that differs in upper and lower case", () => {
  const renamed = { ...photos, name: "Pictures" };
  assert.equal(jobWritten({ ...photos, state: "" }, [renamed]).state, "state/Photos-2.db");
  assert.equal(jobWritten({ ...photos, name: "photos", state: "" }, [photos]).state, "state/photos-2.db");
});

test("a network setting that allows everything leaves the file", () => {
  assert.deepEqual(inFile({ ...photos, noMobile: false, noRoaming: false, wifis: [] }), { ...photos });
});

test("a network setting that keeps the job off a network stays", () => {
  const limits = { noMobile: true, noRoaming: true, wifis: ["Home"] };
  assert.deepEqual(inFile({ ...photos, ...limits }), { ...photos, ...limits });
});

test("the wait after a lost connection leaves the file when it is cleared or the engine's own", () => {
  for (const reconnectFor of ["", "3m", "3m0s"]) assert.ok(!("reconnectFor" in inFile({ ...photos, reconnectFor })), reconnectFor);
  assert.equal(inFile({ ...photos, reconnectFor: "10m" }).reconnectFor, "10m");
});
