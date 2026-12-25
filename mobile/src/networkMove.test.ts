import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Config, JobConfig } from "./api.ts";
import { moveNetworkLimits, withLimits, type OldLimits } from "./networkMove.ts";

const job = (name: string, more: Partial<JobConfig> = {}): JobConfig => ({ name, left: "/a", right: "nas:a", ...more });
const off: OldLimits = { onlyWifi: false, notMetered: false, notRoaming: false };

test("only wifi and no metered connection both keep every job off mobile data", () => {
  for (const old of [{ ...off, onlyWifi: true }, { ...off, notMetered: true }]) {
    assert.deepEqual(withLimits(old, [job("A"), job("B")]), [job("A", { noMobile: true }), job("B", { noMobile: true })]);
  }
});

test("no roaming keeps every job from running while roaming, and nothing more", () => {
  assert.deepEqual(withLimits({ ...off, notRoaming: true }, [job("A")]), [job("A", { noRoaming: true })]);
});

test("a job that already says something about a network keeps it", () => {
  const all = { onlyWifi: true, notMetered: true, notRoaming: true };
  assert.deepEqual(withLimits(all, [job("A", { noMobile: false })]), [job("A", { noMobile: false, noRoaming: true })]);
});

/** The phone's switches and the engine's file, with everything done to them in order. */
function phone(old: OldLimits, jobs: JobConfig[], refuses = false) {
  const done: string[] = [];
  let file: Config = { jobs, version: 3 };
  let switches = old;
  return {
    done,
    file: () => file,
    switches: () => switches,
    limits: async () => switches,
    clear: async (patch: OldLimits) => {
      done.push("clear");
      switches = patch;
    },
    config: async () => file,
    writeConfig: async (next: Config) => {
      done.push("write");
      if (refuses) throw new Error("refused");
      file = next;
    },
  };
}

test("the three switches go off only once the jobs are saved", async () => {
  const p = phone({ ...off, onlyWifi: true }, [job("A")]);
  await moveNetworkLimits(p);
  assert.deepEqual(p.done, ["write", "clear"]);
  assert.deepEqual(p.file(), { jobs: [job("A", { noMobile: true })], version: 3 });
  assert.deepEqual(p.switches(), off);
});

test("a save the engine refuses leaves the switches on for the next start", async () => {
  const old = { ...off, notRoaming: true };
  const p = phone(old, [job("A")], true);
  await assert.rejects(moveNetworkLimits(p));
  assert.deepEqual(p.done, ["write"]);
  assert.deepEqual(p.switches(), old);
});

test("with every switch off nothing is read or written", async () => {
  const p = phone(off, [job("A")]);
  await moveNetworkLimits(p);
  assert.deepEqual(p.done, []);
});

test("without a job the switches go off with nothing to save", async () => {
  const p = phone({ ...off, onlyWifi: true }, []);
  await moveNetworkLimits(p);
  assert.deepEqual(p.done, ["clear"]);
});

const settings = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "screens", "Settings.tsx"), "utf8");

test("a restore reads the jobs before it replaces them, and says when they kept their limits or could not", () => {
  const restore = /const restore = async \([\s\S]*?\n  \};/.exec(settings)?.[0] ?? "";
  const order = ["api.config()", "api.restoreConfig(", "limitsAfterRestore(", "api.writeConfig(", "settings.importedLimits", "errorText(t, e)"].map((m) => restore.indexOf(m));
  assert.ok(!order.includes(-1), order.join());
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test("a restore goes ahead when the jobs before cannot be read, since a broken configuration is when it is needed", () => {
  const restore = /const restore = async \([\s\S]*?\n  \};/.exec(settings)?.[0] ?? "";
  assert.match(restore, /const before = await api\.config\(\)\.then\(\(c\) => c\.jobs, \(\) => \[\]\);/);
});

test("an import reads the jobs before it adds to them, and saves the limits of the new ones", () => {
  const add = /const addImported = async \([\s\S]*?\n  \};/.exec(settings)?.[0] ?? "";
  const order = ["api.config()", "api.applyImport(", "limitsAfterImport(", "api.writeConfig("].map((m) => add.indexOf(m));
  assert.ok(!order.includes(-1), order.join());
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});
