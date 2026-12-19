import { test } from "node:test";
import assert from "node:assert";
import type { QuestHistoryEntry, QuestListItem } from "#/types";
import { loadQuestHistory, recordQuestCompletions } from "#/content/quest-home/history-storage";
import { QUEST_HISTORY_STORAGE_KEY, QUEST_HISTORY_MAX_DATE_MS, QUEST_HISTORY_MAX_ENTRIES } from "#/constants";

const storage = new Map<string, string>();

(globalThis as { window?: unknown }).window = {
  localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
  },
} as unknown as Window;

function setStoredStore(accounts: Record<string, QuestHistoryEntry[]>): void {
  storage.set(
    QUEST_HISTORY_STORAGE_KEY,
    JSON.stringify({ version: 1, accounts }),
  );
}

function validEntry(
  id: string,
  completedAt: number,
  taskType?: string,
): QuestHistoryEntry {
  return { id, name: `quest-${id}`, completedAt, ...(taskType ? { taskType } : {}) };
}

function validQuest(id: string, name: string, taskType?: string): QuestListItem {
  return {
    id,
    name,
    progress: 60,
    target: 60,
    completed: true,
    ...(taskType ? { taskType } : {}),
  };
}

const snowflakeAccount = "12345678901234567";

test("loadQuestHistory returns [] for invalid account id", () => {
  assert.deepEqual(loadQuestHistory("not-a-snowflake"), []);
  assert.deepEqual(loadQuestHistory(""), []);
});

test("loadQuestHistory returns [] when nothing is stored", () => {
  storage.clear();
  assert.deepEqual(loadQuestHistory(snowflakeAccount), []);
});

test("loadQuestHistory returns [] for missing, corrupt, or wrong-version storage", () => {
  storage.clear();
  assert.deepEqual(loadQuestHistory(snowflakeAccount), []);

  storage.set(QUEST_HISTORY_STORAGE_KEY, "{not json");
  assert.deepEqual(loadQuestHistory(snowflakeAccount), []);

  storage.set(QUEST_HISTORY_STORAGE_KEY, JSON.stringify({ version: 2, accounts: {} }));
  assert.deepEqual(loadQuestHistory(snowflakeAccount), []);
});

test("loadQuestHistory skips non-snowflake account keys", () => {
  setStoredStore({
    "not-a-snowflake": [validEntry("a", 1000)],
    [snowflakeAccount]: [validEntry("b", 2000)],
  });
  assert.deepEqual(loadQuestHistory("not-a-snowflake"), []);
  assert.deepEqual(loadQuestHistory(snowflakeAccount), [validEntry("b", 2000)]);
});

test("loadQuestHistory returns stored entries for a valid account", () => {
  const entry = validEntry("quest-1", 1_000_000_000_000);
  setStoredStore({ [snowflakeAccount]: [entry] });
  assert.deepEqual(loadQuestHistory(snowflakeAccount), [entry]);
});

test("loadQuestHistory drops invalid entries", () => {
  setStoredStore({
    [snowflakeAccount]: [
      validEntry("good", 1_000_000_000_000),
      validEntry("zero", 0),
      validEntry("negative", -5),
      validEntry("too-far", QUEST_HISTORY_MAX_DATE_MS + 1),
      validEntry("max", QUEST_HISTORY_MAX_DATE_MS),
    ],
  });
  assert.deepEqual(
    loadQuestHistory(snowflakeAccount),
    [validEntry("good", 1_000_000_000_000), validEntry("max", QUEST_HISTORY_MAX_DATE_MS)],
  );
});

test("loadQuestHistory deduplicates ids and caps entries", () => {
  const first = validEntry("dup", 1_000_000_000_000);
  const second = { ...first, completedAt: 2_000_000_000_000 };
  const many = [first, second, ...Array.from({ length: 250 }, (_, i) => validEntry(`extra-${i}`, i + 1))];
  setStoredStore({ [snowflakeAccount]: many });
  const history = loadQuestHistory(snowflakeAccount);
  assert.equal(history.length, QUEST_HISTORY_MAX_ENTRIES);
  const ids = history.map(entry => entry.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("recordQuestCompletions passes through unchanged for invalid account id", () => {
  const history = [validEntry("a", 1000)];
  const result = recordQuestCompletions("not-a-snowflake", history, []);
  assert.notStrictEqual(result, history);
  assert.deepEqual(result, history);
});

test("recordQuestCompletions writes nothing when there are no new completions", () => {
  storage.clear();
  const history = [validEntry("a", 1000)];
  const result = recordQuestCompletions(snowflakeAccount, history, []);
  assert.deepEqual(result, history);
  assert.equal(storage.has(QUEST_HISTORY_STORAGE_KEY), false);
});

test("recordQuestCompletions skips quests already in history", () => {
  setStoredStore({ [snowflakeAccount]: [validEntry("a", 1000)] });
  const history = [validEntry("a", 1000)];
  const result = recordQuestCompletions(snowflakeAccount, history, [validQuest("a", "A")]);
  assert.deepEqual(result, history);
  const stored = JSON.parse(storage.get(QUEST_HISTORY_STORAGE_KEY)!);
  assert.deepEqual(stored.accounts[snowflakeAccount], [validEntry("a", 1000)]);
});

test("recordQuestCompletions merges stored, in-memory, and new completions", () => {
  setStoredStore({ [snowflakeAccount]: [validEntry("stored", 1000)] });
  const history = [validEntry("memory", 2000)];
  const result = recordQuestCompletions(snowflakeAccount, history, [
    validQuest("new", "New", "WATCH_VIDEO"),
  ]);

  const byId = new Map(result.map(entry => [entry.id, entry]));
  assert.equal(byId.get("stored")?.completedAt, 1000);
  assert.equal(byId.get("memory")?.completedAt, 2000);
  assert.ok(byId.get("new")!.completedAt >= 1000 && byId.get("new")!.completedAt <= Date.now());
  assert.equal(byId.get("new")?.taskType, "WATCH_VIDEO");
  const ids = result.map(entry => entry.id);
  for (let i = 1; i < ids.length; i++) {
    assert.ok(result[i - 1]!.completedAt >= result[i]!.completedAt);
  }
});

test("recordQuestCompletions keeps earliest completedAt per id", () => {
  const earlier = validEntry("shared", 1000);
  const later = { ...earlier, completedAt: 5000 };
  setStoredStore({ [snowflakeAccount]: [later] });
  const history = [earlier];
  const result = recordQuestCompletions(snowflakeAccount, history, []);
  assert.deepEqual(result, [earlier]);
});

test("recordQuestCompletions sorts results descending by completedAt", () => {
  const highAt = Date.now() - 2000;
  const history = [validEntry("low", highAt - 1000), validEntry("high", highAt)];
  const result = recordQuestCompletions(snowflakeAccount, history, [
    validQuest("trigger", "Trigger", "WATCH_VIDEO"),
  ]);

  assert.equal(result[0]!.id, "trigger");
  assert.equal(result[1]!.id, "high");
  assert.equal(result[1]!.completedAt, highAt);
  assert.equal(result[2]!.completedAt, highAt - 1000);
});

test("recordQuestCompletions caps merged results at QUEST_HISTORY_MAX_ENTRIES", () => {
  const history = Array.from({ length: 250 }, (_, i) => validEntry(`h-${i}`, i + 1));
  const result = recordQuestCompletions(snowflakeAccount, history, [
    validQuest("trigger", "Trigger", "WATCH_VIDEO"),
  ]);
  assert.equal(result.length, QUEST_HISTORY_MAX_ENTRIES);
});
