import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { heldKey } from "./deviceConditions.ts";
import type { DevicePolicy } from "./engine.ts";

const fine: DevicePolicy = {
  onlyCharging: false,
  onlyWifi: false,
  minBattery: 0,
  notRoaming: false,
  notMetered: false,
  charging: false,
  onWifi: true,
  battery: 50,
  roaming: false,
  metered: false,
  holding: "",
};

test("runs that wait for power say whether it is the charger or the battery", () => {
  assert.equal(heldKey({ ...fine, onlyCharging: true }), "phone.heldCharging");
  assert.equal(heldKey({ ...fine, minBattery: 60 }), "phone.heldBattery");
  assert.equal(heldKey({ ...fine, minBattery: 60, charging: true }), null);
});

test("the power card says nothing of the network, which each job answers for itself", () => {
  const abroad = { ...fine, onlyWifi: true, notRoaming: true, notMetered: true, onWifi: false, roaming: true, metered: true };
  assert.equal(heldKey(abroad), null);
});

const SRC = dirname(fileURLToPath(import.meta.url));
const screen = readFileSync(join(SRC, "screens", "SyncSettings.tsx"), "utf8");

test("the settings hold no network conditions, and the power card says what runs wait for", () => {
  assert.doesNotMatch(screen, /sync\.network|phone\.(wifi|metered|roaming)/);
  const from = screen.indexOf('<Section title={t("sync.power")}');
  assert.ok(from >= 0);
  assert.match(screen.slice(from, screen.indexOf("</Section>", from)), /\{held \? <Body>\{held\}<\/Body> : null\}/);
});
