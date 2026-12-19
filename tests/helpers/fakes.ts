import type {
  DiscordApi,
  DiscordApiResponse,
  QuestI,
  QuestScoreI,
  WebpackRequire,
} from "#/types";
import { SUPPORTED_TASKS } from "#/constants";
import type { DeepPartialNull } from "./types";

type ModuleId = string | number;

/**
 * Minimal WebpackRequire-shaped fake for tests.
 * Modules are keyed by ID; `c` mirrors Discord's module cache shape.
 */
export function makeWebpackRequire(
  modules: Record<ModuleId, unknown>,
): WebpackRequire {
  const require = ((id: ModuleId): unknown => modules[id]) as WebpackRequire;
  require.c = Object.fromEntries(
    Object.entries(modules).map(([id, exports]) => [id, { exports }]),
  );
  return require;
}

/** QuestScoreI fake backed by a Map of fixture quests. */
export function makeQuestsStore(quests: readonly QuestI[]): QuestScoreI {
  return { quests: new Map(quests.map(quest => [quest.id, quest])) };
}

/**
 * DiscordApi fake with a queued response list.
 * Pass an `Error` (optionally with `status`/`body`) to simulate API rejection.
 */
export function makeApi(
  responses: readonly (DiscordApiResponse | Error)[],
): DiscordApi {
  const queue = [...responses];

  return {
    post: async (): Promise<DiscordApiResponse> => {
      const next = queue.shift();
      if (next instanceof Error) throw next;
      return next ?? {};
    },
  };
}

/**
 * Minimal window fake for history-storage tests.
 * Only localStorage getItem/setItem over a Map-backed store.
 */
export function makeWindow(localStorageStub: Map<string, string>): Window {
  return {
    localStorage: {
      getItem: (key: string) => localStorageStub.get(key) ?? null,
      setItem: (key: string, value: string) => {
        localStorageStub.set(key, value);
      },
    },
  } as unknown as Window;
}

const future = (offsetMs = 1_000_000): string =>
  new Date(Date.now() + offsetMs).toISOString();
const past = (offsetMs = 1_000_000): string =>
  new Date(Date.now() - offsetMs).toISOString();

/** Fixture builder for QuestI; override any field per test. */
export function makeQuest(
  overrides: DeepPartialNull<QuestI>
): QuestI {
  const base: QuestI = {
    id: "1000000000000000001",
    config: {
      expiresAt: future(),
      messages: { questName: "Test Quest" },
      taskConfigV2: {
        tasks: {
          [SUPPORTED_TASKS[0]]: { target: 60 },
        },
      },
    },
    userStatus: {
      completedAt: null as unknown as Date,
      enrolledAt: past(),
      progress: {
        [SUPPORTED_TASKS[0]]: { value: 0 },
      },
    },
  };

  return { ...base, ...(overrides as QuestI) };
}
