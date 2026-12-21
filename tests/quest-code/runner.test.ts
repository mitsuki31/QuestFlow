import { test } from "node:test";
import assert from "node:assert";
import {
  QUEST_MAX_STALL_CHECKS,
  QUEST_STALL_NO_PROGRESS_MS,
} from "#/constants";
import { logger } from "#/utils";
import {
  createStallState,
  processQuest,
  recordStallCheck,
} from "#/content/quest-code/runner";
import type {
  ChannelStore,
  DiscordApi,
  QuestI,
  QuestScoreI,
  QuestStateI,
  QuestStores,
  TaskType,
} from "#/types";

// notifyUI uses window.postMessage; tests run without a DOM.
(globalThis as { window?: unknown }).window = {
  postMessage: () => undefined,
};

const privateChannelStore: ChannelStore = {
  getSortedPrivateChannels: () => [{ id: "private-1" }],
};

function makeRunnerState(overrides: Record<string, unknown>): QuestStateI {
  return {
    quest: { id: "quest-stall", config: { messages: { questName: "stall quest" } } } as unknown as QuestI,
    taskType: "STREAM_ON_DESKTOP" as TaskType,
    secondsNeeded: 10,
    currentProgress: 0,
    completed: false,
    questName: "stall quest",
    ...overrides,
  } as unknown as QuestStateI;
}

function makeStores(api: DiscordApi): QuestStores {
  return {
    questsStore: { quests: new Map() } as QuestScoreI,
    channelStore: privateChannelStore,
    api,
  } as unknown as QuestStores;
}

test("progress change resets stall counter and timer", () => {
  const stall = createStallState(0, 0);

  assert.equal(recordStallCheck(stall, 0, 1_000), false);
  assert.equal(stall.stalledChecks, 1);

  // Progress advances: counters reset.
  assert.equal(recordStallCheck(stall, 5, 2_000), false);
  assert.equal(stall.stalledChecks, 0);
  assert.equal(stall.lastProgress, 5);
  assert.equal(stall.lastProgressAt, 2_000);
});

test("stalls after QUEST_MAX_STALL_CHECKS consecutive no-progress steps", () => {
  const stall = createStallState(0, 0);
  let stalled = false;

  for (let i = 1; i <= QUEST_MAX_STALL_CHECKS; i++) {
    stalled = recordStallCheck(stall, 0, i);
    assert.equal(stalled, i === QUEST_MAX_STALL_CHECKS);
  }
});

test("stalls when no progress for QUEST_STALL_NO_PROGRESS_MS", () => {
  const stall = createStallState(0, 0);

  assert.equal(recordStallCheck(stall, 0, QUEST_STALL_NO_PROGRESS_MS - 1), false);
  assert.equal(recordStallCheck(stall, 0, QUEST_STALL_NO_PROGRESS_MS), true);
});

test("no stall while progress keeps advancing past the time window", () => {
  const stall = createStallState(0, 0);

  for (let i = 1; i <= 20; i++) {
    assert.equal(recordStallCheck(stall, i, i * 10_000), false);
  }
});

test("stall transition logs warn with last progress and last response body", async () => {
  // Real timers force a ~25 s heartbeat cadence before each stall check
  // (9 checks before the 10th trips). Stub timers so the stall path runs
  // synchronously; the stub lives only for this await.
  const origSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = ((cb: (...args: unknown[]) => unknown) => {
    cb();
    return undefined as unknown as ReturnType<typeof setTimeout>;
  }) as unknown as typeof setTimeout;

  try {
    logger.drainEntries();

    const state = makeRunnerState({ currentProgress: 0, secondsNeeded: 10 });
    const stores = makeStores({ post: async () => ({ body: {} }) });
    const result = await processQuest(state, stores);

    assert.equal(result.success, false);
    assert.equal(result.outcome, "stalled");

    const expectedMessage = `Quest ${state.quest.id} stalled — last progress ${state.currentProgress}/${state.secondsNeeded}`;
    const stallWarn = logger.getEntries().find(
      e => e.level === "warn" && e.message === expectedMessage,
    );
    assert.ok(stallWarn, `expected stall warn log entry: ${expectedMessage}`);
    assert.deepEqual(stallWarn!.data, { lastResponse: {} });
  } finally {
    globalThis.setTimeout = origSetTimeout;
  }
});
