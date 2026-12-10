import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { nameFromSides, startingJob } from "./jobName.ts";
import { ADVANCED_SPOTS } from "./jobSpot.ts";

test("a new job is named after the folder on its left side", () => {
  assert.equal(nameFromSides("/storage/emulated/0/DCIM/Camera", "nas:backup/phone"), "Camera");
  assert.equal(nameFromSides("/storage/emulated/0/Music/", ""), "Music");
});

test("without a folder on the left the right side's names it", () => {
  assert.equal(nameFromSides("", "nas:backup/Photos"), "Photos");
  assert.equal(nameFromSides("/", "drive:Documents"), "Documents");
});

test("a side at its root gives no name", () => {
  assert.equal(nameFromSides("", ""), undefined);
  assert.equal(nameFromSides("nas:", "/"), undefined);
});

test("a new job starts from the engine's values for one, with no sides", () => {
  const job = startingJob({ direction: "both", schedule: "@every 1h", brakePercent: 50, left: "x" }, "New job");
  assert.equal(job.direction, "both");
  assert.equal(job.schedule, "@every 1h");
  assert.equal(job.brakePercent, 50);
  assert.equal(job.left, "");
  assert.equal(job.right, "");
  assert.equal(job.name, "New job");
});

test("an engine that sends no values for a new job leaves it empty", () => {
  assert.deepEqual(startingJob(undefined, "New job"), { name: "New job", left: "", right: "", state: "" });
});

const SRC = dirname(fileURLToPath(import.meta.url));
const form = readFileSync(join(SRC, "screens", "JobEdit.tsx"), "utf8");

test("the short form shows the two sides and the direction first, then the name and the schedule, before Advanced", () => {
  const at = (marker: string) => {
    const i = form.indexOf(marker);
    assert.ok(i >= 0, marker);
    return i;
  };
  const order = [
    at("onChange={(left) => setSide({ left })}"),
    at("<WayButton"),
    at("onChange={(right) => setSide({ right })}"),
    at('label={t("edit.name")}'),
    at('label={t("edit.when")}'),
    at('<Disclosure label={t("edit.advanced")}'),
  ];
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test("Advanced starts shut for a new job and open for a saved one", () => {
  assert.match(form, /const \[advanced, setAdvanced\] = useState\(Boolean\(editing\)\)/);
});

test("a refusal under Advanced opens it before pointing there", () => {
  assert.deepEqual([...ADVANCED_SPOTS].sort(), ["exclude", "modWindow", "quiet", "reconnect"]);
});

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "glimstone" ? [] : sources(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.") ? [path] : [];
  });
}

test("nothing on the phone reads or writes global sync defaults", () => {
  const found: string[] = [];
  for (const file of [resolve(SRC, "..", "App.tsx"), ...sources(SRC)]) {
    const text = readFileSync(file, "utf8");
    if (/\.defaults\b|defaults:|lib\/follows|\/inherit"/.test(text)) found.push(file.slice(SRC.length - 3));
  }
  assert.deepEqual(found, []);
});
