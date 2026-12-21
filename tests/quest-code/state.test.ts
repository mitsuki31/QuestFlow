import { test } from "node:test";
import assert from "node:assert";
import type {
  ChannelStore,
  GuildChannelStore,
  QuestI,
  QuestScoreI,
} from "#/types";
import {
  getActiveQuests,
  getChannelId,
  initializeQuestState,
} from "#/content/quest-code/state";
import { SUPPORTED_TASKS } from "#/constants";
import { logger } from "#/utils/logger";
import { makeQuest } from "../helpers/fakes";

const future = new Date(Date.now() + 86_400_000).toISOString();

test("getActiveQuests keeps only enrolled, uncompleted, unexpired, supported quests", () => {
  const store: QuestScoreI = {
    quests: new Map([
      [
        "valid-date",
        (() => {
          const q = makeQuest({ id: "valid-date" });
          q.config.expiresAt = new Date(Date.now() + 86_400_000);
          return q;
        })(),
      ],
      ["valid-iso", makeQuest({ id: "valid-iso" })],
      [
        "expired",
        (() => {
          const q = makeQuest({ id: "expired" });
          q.config.expiresAt = "2000-01-01T00:00:00Z";
          return q;
        })(),
      ],
      [
        "completed",
        makeQuest({
          id: "completed",
          userStatus: { enrolledAt: future, completedAt: future, progress: {} },
        }),
      ],
      ["unenrolled", makeQuest({ id: "unenrolled", userStatus: null })],
      [
        "unsupported",
        makeQuest({
          id: "unsupported",
          config: {
            expiresAt: future,
            application: { id: "app" },
            messages: { questName: "x" },
            // Unsupported task test
            taskConfigV2: { tasks: { UNKNOWN_TASK: { target: 60 } } as any },
          },
        }),
      ],
      [
        "missing-name",
        makeQuest({
          id: "missing-name",
          config: {
            expiresAt: future,
            application: { id: "app" },
            messages: {} as any,  // <-- missing questName
            taskConfigV2: { tasks: { [SUPPORTED_TASKS[0]]: { target: 60 } } },
          },
        }),
      ],
    ]),
  };

  const active = getActiveQuests(store);
  assert.equal(active.length, 3);
  assert.deepEqual(
    active.map(q => q.id).sort(),
    ["missing-name", "valid-date", "valid-iso"],
  );
});

test("getActiveQuests skips quests with missing config", () => {
  const store: QuestScoreI = {
    quests: new Map([
      ["no-config", { id: "no-config" } as unknown as QuestI],
      ["ok", makeQuest({ id: "ok" })],
    ]),
  };

  assert.deepEqual(getActiveQuests(store).map(q => q.id), ["ok"]);
});

test("getActiveQuests treats invalid expiresAt as not expired and warns once", () => {
  const quest = makeQuest({ id: "bad-expiry" });
  quest.config.expiresAt = "not-a-date";
  const store: QuestScoreI = { quests: new Map([[quest.id, quest]]) };

  assert.deepEqual(getActiveQuests(store).map(q => q.id), ["bad-expiry"]);
  getActiveQuests(store);

  const warns = logger
    .getEntries()
    .filter(entry => entry.level === "warn" && entry.message.includes("bad-expiry"));
  assert.equal(warns.length, 1);
});

test("getActiveQuests skips quests suspended into the future", () => {
  const suspended = makeQuest({ id: "suspended" });
  (suspended.userStatus as Record<string, unknown>).questAccessSuspendedUntil = future;

  const pastSuspension = makeQuest({ id: "past-suspension" });
  (pastSuspension.userStatus as Record<string, unknown>).questAccessSuspendedUntil =
    new Date(Date.now() - 60_000).toISOString();

  const store: QuestScoreI = {
    quests: new Map([
      [suspended.id, suspended],
      [pastSuspension.id, pastSuspension],
    ]),
  };

  assert.deepEqual(getActiveQuests(store).map(q => q.id), ["past-suspension"]);
});

test("initializeQuestState falls back to quest id when questName missing", () => {
  const quest = makeQuest({
    id: "no-name",
    config: {
      expiresAt: future,
      application: { id: "app" },
      messages: {},
      taskConfigV2: { tasks: { [SUPPORTED_TASKS[0]]: { target: 60 } } },
    },
  });

  assert.equal(initializeQuestState(quest).questName, "no-name");
});

test("initializeQuestState picks first supported task", () => {
  const quest = makeQuest({
    config: {
      expiresAt: future,
      application: { id: "app-1" },
      messages: { questName: "x" },
      taskConfigV2: {
        tasks: {
          [SUPPORTED_TASKS[3]]: { target: 30 },
          [SUPPORTED_TASKS[0]]: { target: 60 },
        },
      },
    },
    // The config override replaces the fixture default; enroll explicitly so
    // enrolledAt is deterministic instead of Date.now()-based.
    userStatus: {
      enrolledAt: "2026-01-01T00:00:00Z",
      completedAt: null as unknown as Date,
      progress: {},
    },
  });

  const state = initializeQuestState(quest);
  assert.equal(state.taskType, SUPPORTED_TASKS[0]);
  assert.equal(state.secondsNeeded, 60);
  assert.equal(state.applicationId, "app-1");
  assert.equal(state.enrolledAt, new Date("2026-01-01T00:00:00Z").getTime());
  assert.equal(state.completed, false);
});

test("initializeQuestState parses fixture-default enrollment", () => {
  // Pins the behavior the previous test accidentally relied on: a quest with
  // no userStatus override still gets a parsed enrolledAt (fixture default).
  const state = initializeQuestState(makeQuest({ id: "q-enroll" }));
  assert.equal(typeof state.enrolledAt, "number");
  assert.ok(state.enrolledAt > 0 && Number.isFinite(state.enrolledAt));
});

test("initializeQuestState pre-completes when progress meets target", () => {
  const quest = makeQuest({
    userStatus: {
      enrolledAt: future,
      completedAt: new Date(new Date(future).getTime() + 60_000).toISOString(),
      progress: { [SUPPORTED_TASKS[0]]: { value: 60 } },
    },
  });
  assert.equal(initializeQuestState(quest).completed, true);
});

test("initializeQuestState throws on missing task config", () => {
  const quest = makeQuest({
    config: { expiresAt: future, application: { id: "app" }, messages: { questName: "x" } },
  });
  assert.throws(() => initializeQuestState(quest), /has no task configuration/);
});

test("initializeQuestState throws on no supported task", () => {
  const quest = makeQuest({
    config: {
      expiresAt: future,
      application: { id: "app" },
      messages: { questName: "x" },
      taskConfigV2: { tasks: { UNSUPPORTED: { target: 60 } } as any },
    },
  });
  assert.throws(() => initializeQuestState(quest), /has no supported task/);
});

test("initializeQuestState throws when PLAY_ON_DESKTOP lacks application ID", () => {
  const quest = makeQuest({
    config: {
      expiresAt: future,
      application: null,
      messages: { questName: "x" },
      taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 60 } } },
    },
  });
  assert.throws(() => initializeQuestState(quest), /missing application ID/);
});

for (const target of [0, -1, NaN] as const) {
  test(`initializeQuestState throws on invalid target ${String(target)}`, () => {
    const quest = makeQuest({
      config: {
        expiresAt: future,
        application: { id: "app" },
        messages: { questName: "x" },
        taskConfigV2: { tasks: { [SUPPORTED_TASKS[0]]: { target } } },
      },
    });
    assert.throws(() => initializeQuestState(quest), /invalid target duration/);
  });
}

const privateStore: ChannelStore = {
  getSortedPrivateChannels: () => [{ id: "private-1" }],
};

const guildStore: GuildChannelStore = {
  getAllGuilds: () => ({
    g1: { VOCAL: [{ channel: { id: "voice-1" } }] },
  }),
};

const emptyStore: ChannelStore = { getSortedPrivateChannels: () => [] };
const emptyGuildStore: GuildChannelStore = { getAllGuilds: () => ({}) };

test("getChannelId prefers private channel", () => {
  assert.equal(getChannelId(makeQuest({ id: "q" }), privateStore), "private-1");
});

test("getChannelId falls back to guild voice channel", () => {
  assert.equal(getChannelId(makeQuest({ id: "q" }), emptyStore, guildStore), "voice-1");
});

test("getChannelId falls back to quest id when stores absent", () => {
  assert.equal(getChannelId(makeQuest({ id: "q-2" })), "q-2");
  assert.equal(getChannelId(makeQuest({ id: "q-3" }), emptyStore, emptyGuildStore), "q-3");
});
