import assert from "node:assert/strict";
import { test } from "node:test";
import { askStorage, type StorageWays } from "./storageAsk.ts";

function phone(sdk: number, answers: string[] = []) {
  const did: string[] = [];
  const ways: StorageWays = {
    sdk,
    request: async () => {
      did.push("dialog");
      return answers;
    },
    openStorageSettings: async () => void did.push("storage page"),
    openAppSettings: async () => void did.push("app page"),
  };
  return { ways, did };
}

test("Android 11 and later grant file access on the settings page", async () => {
  const { ways, did } = phone(30);
  await askStorage(ways);
  assert.deepEqual(did, ["storage page"]);
});

test("Android 10 asks in the dialog", async () => {
  const { ways, did } = phone(29, ["granted", "granted"]);
  await askStorage(ways);
  assert.deepEqual(did, ["dialog"]);
});

test("Android 8 asks in the dialog too", async () => {
  const { ways, did } = phone(26, ["granted", "granted"]);
  await askStorage(ways);
  assert.deepEqual(did, ["dialog"]);
});

test("a refusal leaves the dialog to be asked again", async () => {
  const { ways, did } = phone(29, ["denied", "denied"]);
  await askStorage(ways);
  assert.deepEqual(did, ["dialog"]);
});

test("once Android stops showing the dialog, the app's settings page opens", async () => {
  const { ways, did } = phone(28, ["never_ask_again", "never_ask_again"]);
  await askStorage(ways);
  assert.deepEqual(did, ["dialog", "app page"]);
});
