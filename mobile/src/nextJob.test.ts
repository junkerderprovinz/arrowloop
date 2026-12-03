import assert from "node:assert/strict";
import { test } from "node:test";
import { nextJobOptions } from "./nextJob.ts";

const jobs = [
  { id: "ssd", name: "SSD to HDD" },
  { id: "hdd", name: "HDD to cloud" },
  { id: "photos", name: "Photos" },
];

test("a job can hand on to any other job, or to none", () => {
  assert.deepEqual(nextJobOptions(jobs, jobs[0]!, "No other job"), [
    { value: "", label: "No other job" },
    { value: "hdd", label: "HDD to cloud" },
    { value: "photos", label: "Photos" },
  ]);
});

test("a job not saved yet may hand on to every job there is", () => {
  assert.equal(nextJobOptions(jobs, { name: "New job" }, "None").length, 4);
});
