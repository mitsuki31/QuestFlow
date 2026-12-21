import { test } from "node:test";
import assert from "node:assert";
import type { WebpackRequire } from "#/types";
import { isApiModule, loadStores } from "#/content/quest-code/processor";
import { makeWebpackRequire } from "../helpers/fakes";

class QuestStore {
  readonly quests = new Map<string, unknown>();
  getQuest(): unknown {
    return undefined;
  }
}

const calls: Array<{ url: string; body?: unknown }> = [];
function recordingPost(): (opts: { url: string; body?: unknown }) => Promise<{ body?: unknown }> {
  return async opts => {
    calls.push(opts);
    return { body: {} };
  };
}

test("isApiModule accepts exports exposing get/post/del functions", () => {
  assert.equal(isApiModule({ get: () => undefined, post: recordingPost() }), true);
  assert.equal(isApiModule({ get: () => undefined, post: recordingPost(), del: () => undefined }), true);
});

test("isApiModule rejects non-objects and exports without API functions", () => {
  assert.equal(isApiModule(null), false);
  assert.equal(isApiModule("string"), false);
  assert.equal(isApiModule(42), false);
  assert.equal(isApiModule({}), false);
  assert.equal(isApiModule({ get: () => undefined }), false);
  assert.equal(isApiModule({ post: recordingPost() }), false);
  assert.equal(isApiModule({ Bo: { get: () => undefined, post: recordingPost() } }), false);
  assert.equal(isApiModule({ get: 1, post: 2 }), false);
});

test("loadStores uses Bo/tn fast path", () => {
  calls.length = 0;
  const bo = { get: () => undefined, post: recordingPost() };
  const require = makeWebpackRequire({
    "1": new QuestStore(),
    "2": { Bo: bo },
  } as Record<string, unknown>);

  const stores = loadStores(require);
  assert.ok(stores, "expected stores to load");
  assert.equal(stores!.api, bo);
  assert.equal(calls.length, 0);
});

test("loadStores falls back to shape-based API discovery", () => {
  calls.length = 0;
  const post = recordingPost();
  const api = { get: () => undefined, post, del: () => undefined };
  const require = makeWebpackRequire({
    "1": new QuestStore(),
    "9": api,
  } as Record<string, unknown>);

  const stores = loadStores(require);
  assert.ok(stores, "expected shape-based discovery to load stores");
  assert.equal(stores!.api, api);
  assert.equal(stores!.api.post, post);
});

test("loadStores returns null without a quests store", () => {
  const require = makeWebpackRequire({
    "9": { get: () => undefined, post: recordingPost() },
  } as Record<string, unknown>);

  assert.equal(loadStores(require), null);
});

test("loadStores returns null without an API module", () => {
  const require = makeWebpackRequire({ "1": new QuestStore() } as Record<string, unknown>);

  assert.equal(loadStores(require), null);
});
