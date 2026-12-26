import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { nameFromSides, startingJob } from "./jobName.ts";
import { foldOf, foldsAt } from "./jobSpot.ts";

test("a new job is named after the folder on its left side", () => {
  assert.equal(nameFromSides("/storage/emulated/0/DCIM/Camera", "nas:backup/phone"), "Camera");
  assert.equal(nameFromSides("/storage/emulated/0/Music/", ""), "Music");
});

test("without a folder on the left the right side's names it", () => {
  assert.equal(nameFromSides("", "nas:backup/Photos"), "Photos");
  assert.equal(nameFromSides("/", "drive:Documents"), "Documents");
});

test("a folder that already names a job gets a number", () => {
  assert.equal(nameFromSides("/storage/emulated/0/DCIM", "", ["DCIM"]), "DCIM-2");
  assert.equal(nameFromSides("/storage/emulated/0/DCIM", "", ["DCIM", "DCIM-2"]), "DCIM-3");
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

test("a new job starts with the network limits the other jobs share", () => {
  const job = startingJob({ schedule: "@every 1h" }, "New job", { noMobile: true, noRoaming: true });
  assert.equal(job.noMobile, true);
  assert.equal(job.noRoaming, true);
  assert.match(form, /startingJob\(engineSettings\?\.newJob, t\("edit\.newJob"\), sharedLimits\(c\.jobs\)\)/);
});

test("an engine that sends no values for a new job leaves it empty", () => {
  assert.deepEqual(startingJob(undefined, "New job"), { name: "New job", left: "", right: "", state: "" });
});

const SRC = dirname(fileURLToPath(import.meta.url));
const form = readFileSync(join(SRC, "screens", "JobEdit.tsx"), "utf8");

/** Where a marker stands in the job screen's source, failing when it is not there. */
const at = (marker: string, from = 0) => {
  const i = form.indexOf(marker, from);
  assert.ok(i >= 0, marker);
  return i;
};
const ascending = (order: number[]) => assert.deepEqual(order, [...order].sort((a, b) => a - b));

test("one card holds the name, the group, the colour, the two sides with the direction between them, the mode and the schedule", () => {
  const card = at('<Section title={t("phone.job")}');
  ascending([
    card,
    at('label={t("edit.name")}', card),
    at('label={t("edit.group")}', card),
    at("<HueRow", card),
    at("onChange={(left) => setSide({ left })}", card),
    at("<WayButton", card),
    at("onChange={(right) => setSide({ right })}", card),
    at('label={t("mode.label")}', card),
    at('label={t("edit.when")}', card),
    at("</Section>", card),
    at('<Disclosure label={t("edit.whatToSync")}'),
  ]);
});

test("each side is a group on the job card, not a card of its own", () => {
  const side = form.slice(at("function SideGroup("), at("const PHONE ="));
  assert.match(side, /<SubCard>/);
  assert.doesNotMatch(side, /<Card>/);
});

test("only a job with one direction is asked for its mode", () => {
  assert.match(form, /\{way === "both" \? null : \(\s*<View ref=\{modeRef\}/);
  assert.equal(form.match(/label=\{t\("mode\.label"\)\}/g)?.length, 1);
});

test("the mode always stands under its name, so the fields above it stay put when it comes and goes", () => {
  const mode = form.slice(at('label={t("mode.label")}'));
  assert.match(mode.slice(0, mode.indexOf("options=")), /\bfull\b/);
});

test("the entry that makes a new group carries the plus", () => {
  assert.match(form, /\{ value: NEW_GROUP, label: t\("groups\.add"\), glyph: "IconAdd" \}/);
});

test("the cron expression stands beside its name, as the other schedule fields do", () => {
  const cron = form.slice(at('label={t("schedule.cron")}'));
  assert.match(cron.slice(0, cron.indexOf("/>")), /\bshort\b/);
});

test("no single Advanced holds the rest", () => {
  assert.doesNotMatch(form, /edit\.advanced/);
});

/** The parts under the job card, by the key of their label and the fold that keeps them open. */
const PARTS = [
  ["edit.whatToSync", "what"],
  ["edit.how", "how"],
  ["edit.foldConflicts", "conflicts"],
  ["edit.foldTiming", "timing"],
] as const;

/** The source of one part, from its Disclosure to the Disclosure's end. */
const part = (key: string) => {
  const from = at(`<Disclosure label={t("${key}")}`);
  return [from, at("</Disclosure>", from)] as const;
};

/** Fails unless every marker stands inside the part, in the order given. */
const holds = (key: string, markers: string[]) => {
  const [from, end] = part(key);
  ascending([from, ...markers.map((m) => at(m, from)), end]);
};

test("after the job card each part opens on its own: what is synced, how, conflicts, timing, the brakes and the usual run", () => {
  const card = at('<Section title={t("phone.job")}');
  ascending([
    card,
    ...PARTS.map(([key]) => at(`<Disclosure label={t("${key}")}`, card)),
    at('<Disclosure label={t("job.brakes")}', card),
    at("<UsualSection", card),
  ]);
  at('<Disclosure label={t("job.usual")}');
  assert.doesNotMatch(form, /edit\.cardSync/);
});

test("each part opens and shuts by itself", () => {
  for (const [, fold] of PARTS) assert.match(form, new RegExp(`open=\\{opened\\.${fold}\\}`));
  assert.match(form, /open=\{opened\.brakes\}/);
  assert.match(form, /<UsualSection[\s\S]*?open=\{opened\.usual\}/);
});

test("what is synced holds the inclusions and the exclusions, each with its lists and own patterns, then empty folders, permissions and links", () => {
  holds("edit.whatToSync", [
    '<SubCard title={t("edit.inclusions")}',
    'way="include"',
    'label={t("edit.ownInclude")}',
    '<SubCard title={t("edit.exclude")}',
    'way="exclude"',
    'label={t("edit.ownExclude")}',
    'label={t("edit.emptyDirs")}',
    'label={t("edit.metadata")}',
    'label={t("edit.links")}',
  ]);
});

test("how to sync holds the comparison, the denied files, the wait for a lost connection, the check after a run and the network", () => {
  holds("edit.how", ['label={t("engine.compareBy")}', 'label={t("edit.ignoreDenied")}', 'label={t("edit.reconnectFor")}', 'label={t("edit.checkAfterRun")}', "<NetworkPart"]);
});

test("the timestamp tolerance shows only for a job that has one of its own", () => {
  assert.match(form, /\{showsTolerance\.current \? \(\s*<View ref=\{modWindowRef\}/);
});

test("conflicts and deleting holds the conflict rule or the age a file needs, and the trash", () => {
  holds("edit.foldConflicts", ['label={t("edit.newerWins")}', "<MinAgeField", 'label={t("edit.trash")}']);
});

test("timing holds the quiet period, the program start and the next job", () => {
  holds("edit.foldTiming", ['label={t("edit.quietPeriod")}', 't("edit.atStartPhone")', 'label={t("edit.then")}']);
});

test("the list's group and colour have no card of their own", () => {
  assert.doesNotMatch(form, /edit\.cardList/);
});

test("every part starts shut for a new job and open for a saved one", () => {
  assert.match(form, /useState\(\(\) => foldsAt\(Boolean\(editing\)\)\)/);
  const folds = ["what", "how", "conflicts", "timing", "brakes", "usual"];
  assert.deepEqual(foldsAt(false), Object.fromEntries(folds.map((f) => [f, false])));
  assert.deepEqual(foldsAt(true), Object.fromEntries(folds.map((f) => [f, true])));
});

test("a refusal opens the part that holds its field before pointing there", () => {
  assert.equal(foldOf("exclude"), "what");
  assert.equal(foldOf("modWindow"), "how");
  assert.equal(foldOf("compareBy"), "how");
  assert.equal(foldOf("quiet"), "timing");
  assert.equal(foldOf("reconnect"), "how");
  for (const spot of ["name", "left", "right", "mode", "schedule"] as const) assert.equal(foldOf(spot), undefined);
});

test("a side's lists are picked and managed from one row", () => {
  const picker = at("function SharedListPicker(");
  const row = at("<ButtonRow>", picker);
  const end = at("</ButtonRow>", row);
  ascending([row, at('label={t("edit.pickLists")}', row), at('label={t("sets.manage")}', row), end]);
});
