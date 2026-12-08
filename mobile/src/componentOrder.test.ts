import assert from "node:assert/strict";
import { test } from "node:test";

import { componentRows, type ComponentRow } from "@glimstone/core/versionCards";

import { componentOrder } from "../../web/src/lib/componentOrder.ts";

test("the phone lists ParleyPort second to last and GlimStone last", () => {
  const rows: ComponentRow[] = [
    { name: "age", kind: "tool", version: "1.4.0" },
    { name: "ParleyPort", kind: "tool", version: "1.5.0" },
    { name: "rclone", kind: "tool", version: "1.76.0" },
    { name: "Yggdrasil", kind: "tool", version: "0.5.15" },
    { name: "GlimStone", kind: "design", version: "5.0.6" },
  ];
  assert.deepEqual(
    componentOrder(componentRows(rows)).map((row) => row.name),
    ["age", "rclone", "Yggdrasil", "ParleyPort", "GlimStone"],
  );
});
