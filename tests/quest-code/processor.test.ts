import { test } from "node:test";
import assert from "node:assert";
import type {
  ChannelStore,
  DiscordApi,
  DiscordApiResponse,
  QuestI,
  QuestScoreI,
  QuestStateI,
  QuestStores,
  TaskType,
} from "#/types";
import { QUEST_HEARTBEAT_MIN_SPACING } from "#/constants";
import { logger, sleep } from "#/utils";
import {
  buildHeartbeatBody,
  classifyStepError,
  parseRetryAfterMs,
  processHeartbeatStep,
  processVideoStep,
  scheduleHeartbeatRequest,
} from "#/content/quest-code/processor";

// notifyUI uses window.postMessage; tests run without a DOM.
(globalThis as { window?: unknown }).window = {
  postMessage: () => undefined,
};

function makeState(overrides: Record<string, unknown>): QuestStateI {
  return {
    quest: { id: "quest-1", config: { messages: { questName: "q" } } } as QuestI,
    taskType: "WATCH_VIDEO" as TaskType,
    secondsNeeded: 10,
    currentProgress: 0,
    completed: false,
    applicationId: "app-1",
    enrolledAt: Date.now(),
    questName: "q",
    ...overrides,
  } as unknown as QuestStateI;
}

function recordingApi(
  handler: (opts: { url: string; body?: unknown }) => unknown,
): DiscordApi & { calls: Array<{ url: string; body?: unknown }> } {
  const calls: Array<{ url: string; body?: unknown }> = [];
  const api: DiscordApi = {
    post: async opts => {
      calls.push(opts);
      return { body: handler(opts) };
    },
  } as DiscordApi;
  return Object.assign(api, { calls });
}

const privateStore: ChannelStore = {
  getSortedPrivateChannels: () => [{ id: "private-1" }],
};

test("parseRetryAfterMs reads body and root numeric/string values", () => {
  assert.equal(parseRetryAfterMs({ body: { retry_after: 5 } }), 5000);
  assert.equal(parseRetryAfterMs({ body: { retryAfter: "2" } }), 2000);
  assert.equal(parseRetryAfterMs({ retryAfter: 3 }), 3000);
  assert.equal(parseRetryAfterMs({ retry_after: "1.5" }), 1500);
});

test("parseRetryAfterMs ignores absent, zero, negative, NaN, and non-numeric values", () => {
  assert.equal(parseRetryAfterMs({}), undefined);
  assert.equal(parseRetryAfterMs({ body: { retry_after: 0 } }), undefined);
  assert.equal(parseRetryAfterMs({ body: { retryAfter: -5 } }), undefined);
  assert.equal(parseRetryAfterMs({ body: { retry_after: NaN } }), undefined);
  assert.equal(
    parseRetryAfterMs({ body: { retryAfter: "not-a-number" } }),
    undefined,
  );
  assert.equal(parseRetryAfterMs({ body: { retry_after: null } }), undefined);
});

test("classifyStepError treats 429 as retryable and honors server wait", () => {
  const result = classifyStepError(
    { status: 429, body: { retry_after: 5 } },
    "Video progress failed for quest-1",
  );
  if (result.ok) throw new Error("expected failure");
  assert.equal(result.retryable, true);
  assert.ok(typeof result.retryAfterMs === "number" && result.retryAfterMs >= 5000);
  assert.match(result.error!.message, /HTTP 429/);
});

test("classifyStepError treats client errors as non-retryable", () => {
  for (const status of [400, 401, 403, 404, 409, 410]) {
    const result = classifyStepError({ status }, "ctx");
    if (result.ok) throw new Error("expected failure");
    assert.equal(result.retryable, false, `status ${status}`);
    assert.match(result.error!.message, new RegExp(`HTTP ${status}`));
  }
});

test("classifyStepError treats server and network errors as retryable", () => {
  for (const status of [500, 502]) {
    const result = classifyStepError({ status }, "ctx");
    if (result.ok) throw new Error("expected failure");
    assert.equal(result.retryable, true, `status ${status}`);
  }
  const result = classifyStepError(new Error("network down"), "ctx");
  if (result.ok) throw new Error("expected failure");
  assert.equal(result.retryable, true);
  assert.match(result.error!.message, /network down/);
});

test("classifyStepError attaches a real Error on every failure branch", () => {
  const inputs: unknown[] = [
    { status: 429, body: { retry_after: 2 } },
    { status: 404, body: { message: "not found" } },
    { status: 503 },
    new Error("boom"),
    "plain string failure",
    null,
    undefined,
    { status: "not-a-number" },
  ];

  for (const input of inputs) {
    const result = classifyStepError(input, "ctx");
    if (result.ok) throw new Error(`expected failure for ${String(input)}`);
    assert.ok(
      result.error instanceof Error,
      `missing Error for ${String(input)}`,
    );
    assert.ok(result.error.message.length > 0);
  }
});

async function expectProcessResult(promise: Promise<unknown>) {
  const result = (await promise) as {
    ok: boolean;
    retryable?: boolean;
    retryAfterMs?: number;
    error?: { message: string };
  };
  if (result.ok) throw new Error("expected failure");
  return result;
}

test("processVideoStep advances progress and notifies UI", async () => {
  const api = recordingApi(() => ({}));
  const state = makeState({ currentProgress: 0 });
  const result = await processVideoStep(state, api);

  assert.equal(result.ok, true);
  assert.equal(api.calls.length, 1);
  assert.equal(api.calls[0]!.url, "/quests/quest-1/video-progress");
  const timestamp = (api.calls[0]!.body as { timestamp?: number })?.timestamp;
  assert.ok(typeof timestamp === "number");
  state.currentProgress = timestamp as number;
});

test("processVideoStep completes when progress reaches target", async () => {
  const api = recordingApi(() => ({}));
  const state = makeState({ currentProgress: 9, secondsNeeded: 10 });
  const result = await processVideoStep(state, api);

  assert.equal(result.ok, true);
  assert.equal(state.completed, true);
  assert.equal(state.currentProgress, 10);
  assert.equal(api.calls.length, 1);
  assert.equal((api.calls[0]!.body as { timestamp?: number }).timestamp, 10);
});

test("processVideoStep posts final timestamp on early completion", async () => {
  const api = recordingApi(() => ({ completed_at: "2026-01-01T00:00:00Z" }));
  const state = makeState({ currentProgress: 0, secondsNeeded: 10 });
  const result = await processVideoStep(state, api);

  assert.equal(result.ok, true);
  assert.equal(state.completed, true);
  assert.equal(api.calls.length, 2);
  assert.equal((api.calls[1]!.body as { timestamp?: number }).timestamp, 10);
});

test("processVideoStep classifies a 400 API rejection as non-retryable", async () => {
  const api = recordingApi(() => {
    throw { status: 400, body: { message: "bad request" } };
  });
  const state = makeState({});
  const result = await expectProcessResult(processVideoStep(state, api));

  assert.equal(result.retryable, false);
  assert.match(result.error!.message, /HTTP 400: bad request/);
});

test("processVideoStep classifies a 429 API rejection as retryable", async () => {
  const api = recordingApi(() => {
    throw { status: 429, body: { retry_after: 5 } };
  });
  const state = makeState({});
  const result = await expectProcessResult(processVideoStep(state, api));

  assert.equal(result.retryable, true);
  assert.ok(typeof result.retryAfterMs === "number" && result.retryAfterMs >= 5000);
  assert.match(result.error!.message, /HTTP 429/);
});

test("processVideoStep classifies a network error as retryable", async () => {
  const api = recordingApi(() => {
    throw new Error("network down");
  });
  const state = makeState({});
  const result = await expectProcessResult(processVideoStep(state, api));

  assert.equal(result.retryable, true);
  assert.match(result.error!.message, /network down/);
});

test("processVideoStep fails non-retryably on invalid targets without POSTing", async () => {
  for (const secondsNeeded of [0, -5, NaN, Infinity]) {
    logger.drainEntries();
    const api = recordingApi(() => ({}));
    const state = makeState({ secondsNeeded });
    const result = await expectProcessResult(processVideoStep(state, api));

    assert.equal(result.retryable, false, `secondsNeeded ${String(secondsNeeded)}`);
    assert.match(result.error!.message, /invalid video target/i);
    assert.equal(api.calls.length, 0, `unexpected POST for ${String(secondsNeeded)}`);
    assert.ok(
      logger.getEntries().some(e => e.level === "warn"),
      `no warn logged for ${String(secondsNeeded)}`,
    );
  }
});

test("buildHeartbeatBody builds desktop and stream bodies", () => {
  const state = makeState({ taskType: "PLAY_ON_DESKTOP", applicationId: "app-1" });
  const stores = { questsStore: {} as QuestScoreI } as unknown as QuestStores;

  assert.deepEqual(buildHeartbeatBody(state, stores, false), {
    application_id: "app-1",
    terminal: false,
  });
  assert.deepEqual(buildHeartbeatBody(state, stores, true), {
    application_id: "app-1",
    terminal: true,
  });
});

test("buildHeartbeatBody memoizes channel ID on state", () => {
  let lookups = 0;
  const store: ChannelStore = {
    getSortedPrivateChannels: () => {
      lookups += 1;
      return [{ id: "private-1" }];
    },
  };
  const state = makeState({ taskType: "WATCH_VIDEO", applicationId: undefined });
  const stores = {
    questsStore: {} as QuestScoreI,
    channelStore: store,
  } as unknown as QuestStores;

  const first = buildHeartbeatBody(state, stores, false);
  const second = buildHeartbeatBody(state, stores, true);

  assert.equal(state.channelId, "private-1");
  assert.equal(lookups, 1);
  assert.deepEqual(first, {
    stream_key: "call:private-1:1",
    terminal: false,
  });
  assert.deepEqual(second, {
    stream_key: "call:private-1:1",
    terminal: true,
  });
  assert.ok(!("application_id" in first));
});

test("buildHeartbeatBody adds application ID for streams when present", () => {
  const state = makeState({ taskType: "WATCH_VIDEO", applicationId: "app-1" });
  const stores = {
    questsStore: {} as QuestScoreI,
    channelStore: privateStore,
  } as unknown as QuestStores;

  const body = buildHeartbeatBody(state, stores, false);
  assert.deepEqual(body, {
    stream_key: "call:private-1:1",
    terminal: false,
    application_id: "app-1",
  });
});

test("processHeartbeatStep fails without a desktop application ID", async () => {
  const api = recordingApi(() => {
    throw new Error("must not be called");
  });
  const state = makeState({ taskType: "PLAY_ON_DESKTOP", applicationId: undefined });
  const stores = { api } as unknown as QuestStores;

  const result = await expectProcessResult(processHeartbeatStep(state, stores));

  assert.equal(result.retryable, false);
  assert.match(result.error!.message, /Missing application ID/);
  assert.equal(api.calls.length, 0);
});

test("scheduleHeartbeatRequest does not serialize distinct keys", async () => {
  const startedAt = Date.now();
  await Promise.all([
    scheduleHeartbeatRequest(() => sleep(20), "quest-a"),
    scheduleHeartbeatRequest(() => sleep(20), "quest-b"),
  ]);
  const elapsed = Date.now() - startedAt;
  assert.ok(
    elapsed < QUEST_HEARTBEAT_MIN_SPACING,
    `distinct keys shared one chain (${elapsed}ms)`,
  );
});

test("scheduleHeartbeatRequest spaces repeated calls for the same key", async () => {
  await scheduleHeartbeatRequest(async () => undefined, "quest-spacing");
  const startedAt = Date.now();
  await scheduleHeartbeatRequest(async () => undefined, "quest-spacing");
  const elapsed = Date.now() - startedAt;
  assert.ok(
    elapsed >= QUEST_HEARTBEAT_MIN_SPACING - 50,
    `same-key calls were not spaced (${elapsed}ms)`,
  );
});

test("scheduleHeartbeatRequest times out a hung request and unblocks its key", async () => {
  await assert.rejects(
    scheduleHeartbeatRequest(() => new Promise<never>(() => {}), "quest-hung", 20),
    /Heartbeat request timed out/,
  );

  const result = await scheduleHeartbeatRequest(async () => "ok", "quest-hung", 20);
  assert.equal(result, "ok");
});

test("scheduleHeartbeatRequest warns when it abandons a hung request", async () => {
  logger.drainEntries();
  await assert.rejects(
    scheduleHeartbeatRequest(() => new Promise<never>(() => {}), "quest-abandon", 20),
    /Heartbeat request timed out/,
  );

  assert.ok(
    logger
      .getEntries()
      .some(e => e.level === "warn" && e.message.includes("quest-abandon")),
    "expected a warn naming the abandoned heartbeat key",
  );
});

test("classifyStepError treats heartbeat timeouts as retryable", () => {
  const result = classifyStepError(new Error("Heartbeat request timed out"), "ctx");
  if (result.ok) throw new Error("expected failure");
  assert.equal(result.retryable, true);
  assert.match(result.error!.message, /timed out/);
});

test("processHeartbeatStep reads stream progress and completes", async () => {
  const api = recordingApi(() => ({ stream_progress_seconds: 7 }));
  const state = makeState({ currentProgress: 0, secondsNeeded: 10 });
  const stores = {
    questsStore: {} as QuestScoreI,
    channelStore: privateStore,
    api,
  } as unknown as QuestStores;

  const result = await processHeartbeatStep(state, stores);

  assert.equal(result.ok, true);
  assert.equal(state.completed, false);
  assert.equal(state.currentProgress, 7);
});

test("processHeartbeatStep completes and sends terminal heartbeat", async () => {
  const api = recordingApi(() => ({ completed_at: "2026-01-01T00:00:00Z" }));
  const state = makeState({ secondsNeeded: 10 });
  const stores = {
    questsStore: {} as QuestScoreI,
    channelStore: privateStore,
    api,
  } as unknown as QuestStores;

  const result = await processHeartbeatStep(state, stores);

  assert.equal(result.ok, true);
  assert.equal(state.completed, true);
  assert.equal(state.currentProgress, 10);
  assert.equal(state.channelId, "private-1");
  assert.equal(api.calls.length, 2);
  assert.equal((api.calls[0]!.body as { terminal?: boolean }).terminal, false);
  assert.equal((api.calls[1]!.body as { terminal?: boolean }).terminal, true);
  assert.equal((api.calls[1]!.body as { stream_key?: string }).stream_key, "call:private-1:1");
});

test("processVideoStep derives timestamp delta from elapsed ms since last POST", async () => {
  const api = recordingApi(() => ({}));
  const state = makeState({ currentProgress: 0, secondsNeeded: 100 });
  const lastVideoAt = Date.now() - 8_000;
  const result = await processVideoStep(state, api, lastVideoAt);

  assert.equal(result.ok, true);
  const timestamp = (api.calls[0]!.body as { timestamp?: number })?.timestamp;
  assert.ok(typeof timestamp === "number");
  // 8 s elapsed ± 1 s jitter => [7, 9)
  assert.ok(timestamp >= 7 && timestamp < 9, `timestamp ${timestamp}`);
});

test("processVideoStep assumes one cadence when last video time is unknown", async () => {
  const api = recordingApi(() => ({}));
  const state = makeState({ currentProgress: 0, secondsNeeded: 100 });
  const result = await processVideoStep(state, api);

  assert.equal(result.ok, true);
  const timestamp = (api.calls[0]!.body as { timestamp?: number })?.timestamp;
  assert.ok(typeof timestamp === "number");
  // QUEST_VIDEO_INTERVAL_MIN 7 s ± 1 s jitter => [6, 8)
  assert.ok(timestamp >= 6 && timestamp < 8, `timestamp ${timestamp}`);
});

test("processVideoStep caps elapsed-based timestamp at secondsNeeded", async () => {
  const api = recordingApi(() => ({}));
  const state = makeState({ currentProgress: 9, secondsNeeded: 10 });
  const result = await processVideoStep(state, api, Date.now() - 8_000);

  assert.equal(result.ok, true);
  assert.equal(state.completed, true);
  assert.equal(state.currentProgress, 10);
  assert.equal((api.calls[0]!.body as { timestamp?: number }).timestamp, 10);
});

test("processVideoStep never rewinds progress on sub-second elapsed", async () => {
  const api = recordingApi(() => ({}));
  const state = makeState({ currentProgress: 5, secondsNeeded: 100 });
  const result = await processVideoStep(state, api, Date.now() - 100);

  assert.equal(result.ok, true);
  assert.equal(api.calls.length, 1);
  const timestamp = (api.calls[0]!.body as { timestamp?: number })?.timestamp;
  assert.ok(typeof timestamp === "number");
  // 100 ms elapsed with -1 s jitter still clamps delta at 0 => no rewind below currentProgress.
  assert.ok(timestamp >= 5, `timestamp ${timestamp} below currentProgress 5`);
  assert.equal(state.completed, false);
  assert.equal(state.currentProgress, timestamp);
});

test("processVideoStep logs POST and Response at debug level", async () => {
  logger.drainEntries();
  const api = recordingApi(() => ({ completed_at: "2026-01-01T00:00:00Z" }));
  const state = makeState({ currentProgress: 9, secondsNeeded: 10 });
  const result = await processVideoStep(state, api, Date.now() - 7_000);

  assert.equal(result.ok, true);
  assert.equal(state.completed, true);

  const posts = logger
    .getEntries()
    .filter(
      e =>
        e.level === "debug"
        && typeof e.message === "string"
        && e.message.startsWith("POST "),
    );
  assert.equal(posts.length, 1);
  assert.equal(posts[0]!.message, "POST /quests/quest-1/video-progress");
  assert.deepEqual(posts[0]!.data, { questId: "quest-1", attempt: 1 });

  const responses = logger.getEntries().filter(e => e.level === "debug" && e.message === "Response");
  assert.equal(responses.length, 1);
  assert.deepEqual(responses[0]!.data, {
    questId: "quest-1",
    status: "ok",
    progress: 10,
  });
});

test("processVideoStep numbers attempts and treats a present body as ok", async () => {
  logger.drainEntries();
  const api = recordingApi(() => ({}));
  const state = makeState({ currentProgress: 0, secondsNeeded: 100 });
  const result = await processVideoStep(state, api, Date.now() - 7_000, 2);

  assert.equal(result.ok, true);
  assert.equal(state.completed, false);

  const posts = logger
    .getEntries()
    .filter(
      e =>
        e.level === "debug"
        && typeof e.message === "string"
        && e.message.startsWith("POST "),
    );
  assert.equal(posts.length, 1);
  assert.deepEqual(posts[0]!.data, { questId: "quest-1", attempt: 2 });

  const responses = logger.getEntries().filter(e => e.level === "debug" && e.message === "Response");
  assert.equal(responses.length, 1);
  assert.equal((responses[0]!.data as { status: string }).status, "ok");
  const progress = (responses[0]!.data as { progress: number }).progress;
  // 7 s elapsed ± 1 s jitter => [6, 8)
  assert.ok(progress >= 6 && progress < 8, `progress ${progress}`);
});

test("processHeartbeatStep logs POST and Response at debug level", async () => {
  logger.drainEntries();
  const api = recordingApi(() => ({ stream_progress_seconds: 4 }));
  const state = makeState({
    taskType: "STREAM_ON_DESKTOP" as TaskType,
    currentProgress: 0,
    secondsNeeded: 10,
  });
  const stores = {
    questsStore: {} as QuestScoreI,
    channelStore: privateStore,
    api,
  } as unknown as QuestStores;
  const result = await processHeartbeatStep(state, stores, 3);

  assert.equal(result.ok, true);
  assert.equal(state.currentProgress, 4);

  const posts = logger
    .getEntries()
    .filter(
      e =>
        e.level === "debug"
        && typeof e.message === "string"
        && e.message.startsWith("POST "),
    );
  assert.equal(posts.length, 1);
  assert.equal(posts[0]!.message, "POST /quests/quest-1/heartbeat");
  assert.deepEqual(posts[0]!.data, { questId: "quest-1", attempt: 3 });

  const responses = logger.getEntries().filter(e => e.level === "debug" && e.message === "Response");
  assert.equal(responses.length, 1);
  assert.deepEqual(responses[0]!.data, {
    questId: "quest-1",
    status: "ok",
    progress: 0,
  });
});

test("processHeartbeatStep logs an empty body as empty", async () => {
  logger.drainEntries();
  const api = { post: async () => ({} as DiscordApiResponse) } as DiscordApi;
  const state = makeState({
    taskType: "STREAM_ON_DESKTOP" as TaskType,
    currentProgress: 0,
    secondsNeeded: 10,
  });
  const stores = {
    questsStore: {} as QuestScoreI,
    channelStore: privateStore,
    api,
  } as unknown as QuestStores;
  const result = await processHeartbeatStep(state, stores);

  assert.equal(result.ok, true);
  const responses = logger.getEntries().filter(e => e.level === "debug" && e.message === "Response");
  assert.equal(responses.length, 1);
  assert.equal((responses[0]!.data as { status: string }).status, "empty");
  assert.equal((responses[0]!.data as { progress: number }).progress, 0);
});
