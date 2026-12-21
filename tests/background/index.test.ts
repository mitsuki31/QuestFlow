import { test } from "node:test";
import assert from "node:assert";

type Listener = (
  request: unknown,
  sender: unknown,
  sendResponse: (response?: unknown) => void,
) => unknown;

interface Sender {
  tab?: { id?: number; url?: string };
}

const harness = {
  listener: null as Listener | null,
  injections: [] as unknown[],
};

const chromeFake = {
  runtime: {
    getManifest: () => ({ version: "9.9.9" }),
    onInstalled: { addListener: () => {} },
    onMessage: {
      addListener: (fn: Listener) => {
        harness.listener = fn;
      },
    },
  },
  scripting: {
    executeScript: async (injection: unknown) => {
      harness.injections.push(injection);
      return [];
    },
  },
};

(globalThis as unknown as { chrome: unknown }).chrome = chromeFake;
await import("#/background/index");

async function send(request: unknown, sender: Sender) {
  const listener = harness.listener;
  assert.ok(listener, "background registered an onMessage listener");
  harness.injections.length = 0;

  const responses: unknown[] = [];
  const returned = listener(request, sender, response => responses.push(response));
  await new Promise(resolve => setImmediate(resolve));

  return { returned, responses, injections: [...harness.injections] };
}

const discordSender: Sender = {
  tab: { id: 7, url: "https://discord.com/quest-home" },
};

test("getVersion responds with manifest version", async () => {
  const { responses, returned } = await send({ action: "getVersion" }, discordSender);
  assert.deepEqual(responses, [{ version: "9.9.9" }]);
  assert.equal(returned, true);
});

test("unknown action rejected with exactly one response", async () => {
  const { responses, returned, injections } = await send(
    { action: "stealSecrets" },
    discordSender,
  );
  assert.deepEqual(responses, [{ success: false, error: "Unknown action" }]);
  assert.equal(returned, false);
  assert.equal(injections.length, 0);
});

test("executeQuestCode rejects non-Discord sender URL", async () => {
  const { responses, returned, injections } = await send(
    { action: "executeQuestCode" },
    { tab: { id: 7, url: "https://evil.example/quest-home" } },
  );
  assert.deepEqual(responses, [{ success: false, error: "Invalid Discord tab" }]);
  assert.equal(returned, false);
  assert.equal(injections.length, 0);
});

test("executeQuestCode rejects sender without tab", async () => {
  const { responses, returned, injections } = await send(
    { action: "executeQuestCode" },
    {},
  );
  assert.deepEqual(responses, [{ success: false, error: "Invalid Discord tab" }]);
  assert.equal(returned, false);
  assert.equal(injections.length, 0);
});

test("executeQuestCode injects on Discord tab", async () => {
  const { responses, returned, injections } = await send(
    { action: "executeQuestCode" },
    discordSender,
  );
  assert.deepEqual(responses, [{ success: true }]);
  assert.equal(returned, true);
  assert.equal(injections.length, 2);
});

test("resolveQuestAccount rejects non-Discord sender URL", async () => {
  const { responses, returned, injections } = await send(
    { action: "resolveQuestAccount" },
    { tab: { id: 7, url: "https://discord.com.evil.example/" } },
  );
  assert.deepEqual(responses, [{ success: false, error: "Invalid Discord tab" }]);
  assert.equal(returned, false);
  assert.equal(injections.length, 0);
});

test("resolveQuestAccount injects on Discord tab", async () => {
  const { responses, returned, injections } = await send(
    { action: "resolveQuestAccount" },
    { tab: { id: 7, url: "https://canary.discord.com/quests" } },
  );
  assert.deepEqual(responses, [{ success: true }]);
  assert.equal(returned, true);
  assert.equal(injections.length, 1);
});
