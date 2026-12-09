import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// Android 12 and later hold a foreground service's notification back for ten
// seconds unless the app asks otherwise, and a short preview is over by then.

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const service = readFileSync(join(ROOT, "mobile/native/java/arrowloop/halleluja/design/EngineService.kt"), "utf8");

test("the notification of work under way shows at once", () => {
  const start = service.indexOf("private fun notification(");
  assert.ok(start >= 0, "EngineService.notification is gone");
  const body = service.slice(start, service.indexOf("\n    }\n", start));
  assert.match(body, /\.setForegroundServiceBehavior\(NotificationCompat\.FOREGROUND_SERVICE_IMMEDIATE\)/);
});
