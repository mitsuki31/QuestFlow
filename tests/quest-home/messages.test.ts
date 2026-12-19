import { test } from "node:test";
import assert from "node:assert";
import {
  handleQuestMessage,
  isQuestMessage,
} from "#/content/quest-home/messages";
import type { QuestListItem, SupportedQuestMessage } from "#/types";
import { questState } from "#/content/quest-home/state";

// history-storage.ts reads/writes window.localStorage at runtime; tests run
// without a DOM, so provide a minimal Map-backed fake before state methods run.
const storage = new Map<string, string>();
(globalThis as { window?: unknown }).window = {
  localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
  },
};

const accountId = "1000000000000000001";
const validQuest: QuestListItem = {
  id: "quest-1",
  name: "Daily video",
  progress: 30,
  target: 60,
  completed: false,
};

function message(overrides: unknown): SupportedQuestMessage {
  return overrides as SupportedQuestMessage;
}

test("isQuestMessage accepts well-formed messages", () => {
  assert.equal(
    isQuestMessage(message({
      prefix: "DISCORD_QUEST_COMPLETER",
      type: "QUEST_LIST",
      data: [validQuest],
    })),
    true,
  );
  assert.equal(
    isQuestMessage(message({
      prefix: "DISCORD_QUEST_COMPLETER",
      type: "QUEST_UPDATE",
      data: { ...validQuest },
    })),
    true,
  );
  assert.equal(
    isQuestMessage(message({
      prefix: "DISCORD_QUEST_COMPLETER",
      type: "QUEST_ACCOUNT",
      data: { accountId },
    })),
    true,
  );
  assert.equal(
    isQuestMessage(message({
      prefix: "DISCORD_QUEST_COMPLETER",
      type: "QUEST_LOG",
      data: [{ level: "info", message: "hi", timestamp: Date.now() }],
    })),
    true,
  );
});

test("isQuestMessage rejects malformed messages", () => {
  assert.equal(isQuestMessage(null), false);
  assert.equal(isQuestMessage("not an object"), false);
  assert.equal(
    isQuestMessage(message({ prefix: "OTHER", type: "QUEST_LIST", data: [] })),
    false,
  );
  assert.equal(
    isQuestMessage(message({ prefix: "DISCORD_QUEST_COMPLETER", type: "UNKNOWN" })),
    false,
  );
  assert.equal(
    isQuestMessage(message({ prefix: "DISCORD_QUEST_COMPLETER", type: "QUEST_LIST", data: "not-array" })),
    false,
  );
  assert.equal(
    isQuestMessage(message({
      prefix: "DISCORD_QUEST_COMPLETER",
      type: "QUEST_LIST",
      data: [{ ...validQuest, progress: NaN }],
    })),
    false,
  );
  assert.equal(
    isQuestMessage(message({
      prefix: "DISCORD_QUEST_COMPLETER",
      type: "QUEST_ACCOUNT",
      data: { accountId: "short" },
    })),
    false,
  );
  assert.equal(
    isQuestMessage(message({
      prefix: "DISCORD_QUEST_COMPLETER",
      type: "QUEST_LOG",
      data: [{ level: "info", message: "hi" }],
    })),
    false,
  );
  assert.equal(
    isQuestMessage(message({
      prefix: "DISCORD_QUEST_COMPLETER",
      type: "QUEST_LOG",
      data: [{ level: "info", timestamp: Date.now() }],
    })),
    false,
  );
});

test("QUEST_ACCOUNT null marks history unavailable", () => {
  handleQuestMessage(message({
    prefix: "DISCORD_QUEST_COMPLETER",
    type: "QUEST_ACCOUNT",
    data: { accountId: null },
  }));
  assert.equal(questState.getState().accountId, null);
  assert.equal(questState.getState().historyStatus, "unavailable");
});

test("QUEST_ACCOUNT valid id sets account", () => {
  handleQuestMessage(message({
    prefix: "DISCORD_QUEST_COMPLETER",
    type: "QUEST_ACCOUNT",
    data: { accountId },
  }));
  assert.equal(questState.getState().accountId, accountId);
  assert.equal(questState.getState().historyStatus, "ready");
});

test("QUEST_LIST replaces quests", () => {
  handleQuestMessage(message({
    prefix: "DISCORD_QUEST_COMPLETER",
    type: "QUEST_LIST",
    data: [validQuest],
    accountId,
  }));
  assert.equal(questState.getQuests().length, 1);
  const [first] = questState.getQuests();
  assert.ok(first);
  assert.equal(first.id, "quest-1");
});

test("QUEST_UPDATE keeps existing taskType when omitted", () => {
  handleQuestMessage(message({
    prefix: "DISCORD_QUEST_COMPLETER",
    type: "QUEST_UPDATE",
    data: { ...validQuest, taskType: "PLAY_ACTIVITY" },
    accountId,
  }));
  handleQuestMessage(message({
    prefix: "DISCORD_QUEST_COMPLETER",
    type: "QUEST_UPDATE",
    data: {
      id: validQuest.id,
      name: validQuest.name,
      progress: validQuest.progress,
      target: validQuest.target,
      completed: validQuest.completed,
    },
    accountId,
  }));
  const quest = questState.getState().quests.get("quest-1");
  assert.ok(quest);
  assert.equal(quest.taskType, "PLAY_ACTIVITY");
});

test("QUEST_LOG accepts entries without breaking state", () => {
  const before = questState.getState().accountId;
  handleQuestMessage(message({
    prefix: "DISCORD_QUEST_COMPLETER",
    type: "QUEST_LOG",
    data: [{ level: "info", message: "log", timestamp: Date.now() }],
  }));
  assert.equal(questState.getState().accountId, before);
});
