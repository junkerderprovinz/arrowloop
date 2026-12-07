import assert from "node:assert/strict";
import { test } from "node:test";
import { de, en } from "../../web/src/lib/i18n.data.ts";
import { usageLine } from "../../web/src/lib/relayUsage.ts";
import { translator } from "./translate.ts";

test("the relay card counts the day's allowance in the relay's own units", () => {
  assert.equal(usageLine({ used: 800_000_000, daily: 2_000_000_000 }, translator(en), "en"), "Today 0.8 GB of 2 GB");
});

test("the relay card writes the day's use the way the reader's language writes numbers", () => {
  assert.equal(usageLine({ used: 1_250_000_000, daily: 2_000_000_000 }, translator(de), "de"), "Heute 1,3 GB von 2 GB");
});

test("a small use is named in its own unit rather than as nothing", () => {
  assert.equal(usageLine({ used: 42_000_000, daily: 2_000_000_000 }, translator(en), "en"), "Today 42 MB of 2 GB");
});
