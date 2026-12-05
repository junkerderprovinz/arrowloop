import assert from "node:assert/strict";
import { test } from "node:test";
import { nestedSide } from "./nestedSides.ts";

const phone = "/storage/emulated/0";

test("a target inside its source is said at the target, with the folder to keep out", () => {
  assert.deepEqual(nestedSide({ left: phone, right: `${phone}/ALZiel` }), { spot: "right", folder: "ALZiel" });
});

test("a source inside its target is said at the source", () => {
  assert.deepEqual(nestedSide({ left: `${phone}/DCIM/Camera/`, right: phone }), { spot: "left", folder: "DCIM/Camera" });
});

test("folders that only begin alike are apart", () => {
  assert.equal(nestedSide({ left: `${phone}/Fotos`, right: `${phone}/Fotos-alt` }), null);
  assert.equal(nestedSide({ left: `${phone}/DCIM`, right: "nas:backup" }), null);
});

test("an exclusion that names the inner folder lets the job through", () => {
  for (const pattern of ["ALZiel", "ALZiel/", "/ALZiel", "/ALZiel/", "/ALZiel/**"]) {
    assert.equal(nestedSide({ left: phone, right: `${phone}/ALZiel`, exclude: [pattern] }), null, pattern);
  }
  assert.equal(nestedSide({ left: phone, right: `${phone}/Sicherung/ALZiel`, exclude: ["Sicherung/"] }), null);
});

test("an exclusion of something else does not", () => {
  assert.deepEqual(nestedSide({ left: phone, right: `${phone}/ALZiel`, exclude: ["Android/", "/Music"] }), {
    spot: "right",
    folder: "ALZiel",
  });
});

test("patterns and lists the form cannot read are left to the engine", () => {
  const right = `${phone}/ALZiel`;
  assert.equal(nestedSide({ left: phone, right, exclude: ["AL*"] }), null);
  assert.equal(nestedSide({ left: phone, right, include: ["DCIM/**"] }), null);
  assert.equal(nestedSide({ left: phone, right, excludeSets: ["ziel"] }), null);
});
