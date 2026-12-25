import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SRC = dirname(fileURLToPath(import.meta.url));
const read = (...path: string[]) => readFileSync(join(SRC, ...path), "utf8");
const part = read("networkPart.tsx");
const picker = read("wifiPicker.tsx");

const at = (text: string, marker: string) => {
  const i = text.indexOf(marker);
  assert.ok(i >= 0, marker);
  return i;
};

test("the network part asks for mobile data, roaming, wifis and the VPN in that order", () => {
  const order = ['label={t("edit.mobileData")}', 'label={t("edit.roaming")}', "<Wifis", 'label={t("edit.vpn")}'].map((marker) => at(part, marker));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test("roaming is asked only while mobile data is on, and switching mobile data off leaves it as it is", () => {
  assert.match(part, /\{job\.noMobile \? null : \(\s*<Toggle\s+label=\{t\("edit\.roaming"\)\}/);
  assert.match(part, /set\(\{ noMobile: on \? undefined : true \}, true\)/);
});

test("location access is asked for by a button or a chosen wifi, never by opening the screen", () => {
  const mounted = /useEffect\(\(\) => \{[\s\S]*?\}, \[[^\]]*\]\);/g;
  for (const [effect] of picker.matchAll(mounted)) assert.doesNotMatch(effect, /askForAccess|requestAccess|explained/);
  assert.match(picker, /PermissionsAndroid\.request/);
});

test("the wifis of a job and those of a VPN are picked with the same controls", () => {
  assert.match(part, /<WifiNames\b/);
  assert.match(read("screens", "VpnWifi.tsx"), /<WifiNames\b/);
});

test("a wifi goes only on a second press", () => {
  assert.match(picker, /<ConfirmButton[\s\S]*?labelKey="edit\.remove"/);
});

test("a job that waits for a network says so where its next run stands", () => {
  const jobs = read("screens", "Jobs.tsx");
  assert.ok(at(jobs, "{next ? <Caption>") < at(jobs, "t(`jobs.held.${job.held}`)"));
  assert.match(read("screens", "JobLive.tsx"), /t\(`jobs\.held\.\$\{job\.held\}`\)/);
});
