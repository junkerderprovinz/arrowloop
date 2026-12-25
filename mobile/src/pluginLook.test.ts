import assert from "node:assert/strict";
import { test } from "node:test";
import { pluginLook } from "./pluginLook.ts";
import { RAMPS, stoneStep, type Step } from "./stone.ts";

const base = {
  theme: "system",
  oled: false,
  accent: "#1D99F3",
  tone: undefined,
  toneStrength: "soft",
  lock: false,
  shape: "soft",
} as const;

test("the picker gets the accent the screens show, with its ink, for either look", () => {
  const look = pluginLook(base, undefined, 8);
  for (const { accent, ink } of [look.light, look.dark]) assert.deepEqual([accent, ink], ["#1D99F3", "#161616"]);
});

test("the system's colour differs between the two looks", () => {
  const look = pluginLook({ ...base, accent: "system" }, { light: "#3a5ba9", dark: "#b0c6ff" }, 8);
  assert.equal(look.light.accent, "#3a5ba9");
  assert.equal(look.light.ink, "#FFFFFF");
  assert.equal(look.dark.accent, "#b0c6ff");
});

test("the system's colour on a phone without one falls back to the default", () => {
  const look = pluginLook({ ...base, accent: "system" }, undefined, 8);
  assert.equal(look.light.accent, "#FCC419");
});

test("the theme, OLED, the lock and the shape come along", () => {
  const look = pluginLook({ ...base, theme: "dark", oled: true, lock: true, shape: "leaf" }, undefined, 20);
  assert.equal(look.theme, "dark");
  assert.equal(look.oled, true);
  assert.equal(look.lock, true);
  assert.equal(look.leaf, true);
  assert.equal(look.radius, 20);
});

test("the stone comes along in the ground tone, black under OLED", () => {
  const { light, dark } = pluginLook(base, undefined, 8);
  assert.equal(dark.background, stoneStep(RAMPS.dark.background as Step, "#1D99F3", undefined, "soft"));
  assert.equal(light.surface, stoneStep(RAMPS.light.surface, "#1D99F3", undefined, "soft"));
  const warm = pluginLook({ ...base, tone: "#FCC419", toneStrength: "strong", oled: true }, undefined, 8).dark;
  assert.equal(warm.background, "#000000");
  assert.equal(warm.surface, stoneStep(RAMPS.oled.surface, "#1D99F3", "#FCC419", "strong"));
  for (const color of Object.values(warm)) assert.match(color, /^#[0-9a-fA-F]{6}$/);
});
