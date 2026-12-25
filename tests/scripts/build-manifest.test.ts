import { test } from "node:test";
import assert from "node:assert";
import { buildRulesJson } from "../../scripts/build-manifest";

const JSONC_SOURCE = `[
  {
    "id": 1,
    "priority": 1,
    "action": {
      "type": "modifyHeaders",
      "requestHeaders": [
        {
          "header": "User-Agent",
          "operation": "set",
          // Synced from ELECTRON_USER_AGENT in src/constants.ts at build time.
          "value": "stale-ua"
        }
      ]
    },
    "condition": { "urlFilter": "*discord.com/*" }
  }
]`;

test("buildRulesJson strips JSONC comments and emits strict JSON", () => {
  const out = buildRulesJson(JSONC_SOURCE, "synced-ua");
  const parsed = JSON.parse(out); // throws if comments survived

  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].action.requestHeaders[0].value, "synced-ua");
  assert.ok(!out.includes("//"));
});

test("buildRulesJson leaves rules without requestHeaders untouched", () => {
  const out = buildRulesJson(`[{"id":1},{"action":{"type":"modifyHeaders"}}]`, "ua");

  assert.deepEqual(JSON.parse(out), [{ id: 1 }, { action: { type: "modifyHeaders" } }]);
});
