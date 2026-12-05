import assert from "node:assert/strict";
import { test } from "node:test";
import { de } from "../../web/src/lib/i18n.data.ts";
import { sidePair } from "./sides.ts";

const t = (key: string) => de[key as keyof typeof de] ?? key;

test("the phone's storage roots go by their name rather than by their last folder", () => {
  assert.deepEqual(sidePair("/storage/emulated/0", "/storage/emulated/0/ALZiel", t), ["Gerätespeicher", "ALZiel"]);
  assert.deepEqual(sidePair("/storage/1A2B-3C4D", "/storage/emulated/0/Sicherung", t), ["SD-Karte", "Sicherung"]);
});

test("two folders on the phone still go by their last folder", () => {
  assert.deepEqual(sidePair("/storage/emulated/0/DCIM", "/storage/emulated/0/ALZiel", t), ["DCIM", "ALZiel"]);
});
