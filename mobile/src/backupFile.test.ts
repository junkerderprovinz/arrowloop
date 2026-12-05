import assert from "node:assert/strict";
import { test } from "node:test";
import { backupLocked } from "../../web/src/lib/backupKey.ts";
import { ownBackup, ownBackupFile } from "./backupFile.ts";


test("the phone's backup carries the key the engine handed out", () => {
  const file = ownBackupFile({ language: "de" }, { jobs: [] }, { age: "YWdl" });
  const back = ownBackup(file);
  assert.deepEqual(back, { settings: { language: "de" }, config: { jobs: [] }, appKey: { age: "YWdl" } });
  assert.equal(backupLocked(file), true);
});

test("a key in the clear leaves the phone's backup unlocked", () => {
  const file = ownBackupFile({}, { jobs: [] }, { plain: "3f".repeat(32) });
  assert.equal(backupLocked(file), false);
  assert.deepEqual(ownBackup(file)?.appKey, { plain: "3f".repeat(32) });
});

test("an older phone backup without a key still reads", () => {
  const older = JSON.stringify({ kind: "arrowloop-settings", version: 1, settings: {}, config: { jobs: [] } });
  assert.deepEqual(ownBackup(older), { settings: {}, config: { jobs: [] }, appKey: undefined });
});

test("other files are not taken for the phone's backup", () => {
  assert.equal(ownBackup(JSON.stringify({ appKey: { plain: "3f" }, jobs: [] })), null);
  assert.equal(ownBackup("***** luckyBackup *****"), null);
});
