import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { componentText } from "@glimstone/core/componentTexts";
import { createEncryptionCardFlow, encryptionPasswordError } from "@glimstone/core/encryptionCard";
import { codesFor } from "./recoveryCodes.ts";

const SRC = dirname(fileURLToPath(import.meta.url));
const words = componentText("en").encryptionCard;
const refusal = (code: string) => Object.assign(new Error(`engine: ${code}`), { code });

/** The card's flow over an engine that knows one password. */
function card(right: string) {
  const sent: (string | undefined)[] = [];
  const said: string[] = [];
  const flow = createEncryptionCardFlow(() => ({
    text: words,
    app: "ArrowLoop",
    signedOff: true,
    onNewCodes: codesFor(
      (current) => {
        sent.push(current);
        return current === right ? Promise.resolve({ codes: ["one", "two"] }) : Promise.reject(refusal("wrongPassword"));
      },
      (e) => (e as Error).message,
    ),
    notify: (message) => said.push(message),
  }));
  return { flow, sent, said };
}

test("new codes wait for the password", async () => {
  const { flow, sent } = card("open sesame");
  await flow.make();
  assert.equal(flow.state().asking, true);
  assert.deepEqual(sent, []);
});

test("the right password brings the codes", async () => {
  const { flow, sent } = card("open sesame");
  await flow.make();
  flow.setPassword("open sesame");
  await flow.make();
  assert.deepEqual(sent, ["open sesame"]);
  assert.deepEqual(flow.state().codes, ["one", "two"]);
  assert.equal(flow.state().asking, false);
});

test("a wrong password is said at its field, and the field stays", async () => {
  const { flow, said } = card("open sesame");
  await flow.make();
  flow.setPassword("guess");
  await flow.make();
  assert.equal(flow.state().asking, true);
  assert.equal(encryptionPasswordError(flow.state(), words), words.wrong);
  assert.deepEqual(said, []);
});

test("any other refusal comes in the app's words", async () => {
  const ask = codesFor(() => Promise.reject(refusal("noPassword")), () => "Set a password first");
  await assert.rejects(ask("open sesame"), { message: "Set a password first" });
  const slow = codesFor(() => Promise.reject(refusal("throttled")), () => "");
  assert.equal(await slow("open sesame"), "throttled");
});

test("the card asks for the password and hands it to the engine", () => {
  const read = (file: string) => readFileSync(join(SRC, file), "utf8");
  assert.match(read("security.tsx"), /signedOff: true/);
  assert.match(read("api.ts"), /newKeyCodes: \(current\?: string\) =>\s*call<[^>]+>\("\/api\/key\/codes", \{ method: "POST", body: JSON\.stringify\(\{ current \}\) \}\)/);
});
