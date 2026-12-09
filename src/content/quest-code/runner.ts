import {
  QUEST_HEARTBEAT_INTERVAL,
  QUEST_HEARTBEAT_JITTER,
  QUEST_RETRY_BASE_DELAY,
  QUEST_RETRY_MAX_ATTEMPTS,
  QUEST_RETRY_MAX_DELAY,
} from "../../constants";
import { sendUpdate, setMessageAccountId } from "../../shared/messaging";
import type { WebpackRequire, NewWindowI, QuestStateI, QuestStores } from "../../types";
import { sleep, withRetry } from "../../utils";
import { loadStores, processVideoStep, processHeartbeatStep } from "./processor";
import { getActiveQuests, initializeQuestState } from "./state";

type QuestResult = {
  success: boolean;
  quest: {
    id: QuestStateI["quest"]["id"];
    name: QuestStateI["questName"];
  };
  error: Error | null;
};

async function processQuest(
  state: QuestStateI,
  stores: QuestStores,
): Promise<QuestResult> {
  const quest = {
    id: state.quest.id,
    name: state.questName,
  };

  let attempts = 0;

  while (!state.completed) {
    const isVideo = state.taskType.startsWith("WATCH_VIDEO");

    try {
      const result = isVideo
        ? await processVideoStep(state, stores.api)
        : await processHeartbeatStep(state, stores);

      if (!result.ok) {
        if (!result.retryable) {
          throw result.error;
        }

        attempts++;

        if (attempts >= QUEST_RETRY_MAX_ATTEMPTS) {
          throw new Error(
            `Giving up at ${attempts} attempts on quest ID: ${state.quest.id} (${result.error.message})`,
          );
        }

        const backoffDelay = Math.min(
          QUEST_RETRY_MAX_DELAY,
          QUEST_RETRY_BASE_DELAY * 2 ** (attempts - 1),
        ) + Math.random() * 1_000;

        await sleep(result.retryAfterMs ?? backoffDelay);
        continue;
      }

      // A successful step resets the failed-attempt counter.
      attempts = 0;

      if (!state.completed) {
        const sleepTime = isVideo
          ? 1_000 + Math.random() * 500
          : QUEST_HEARTBEAT_INTERVAL + Math.random() * QUEST_HEARTBEAT_JITTER;

        await sleep(sleepTime);
      }
    } catch (err: unknown) {
      return {
        success: false,
        quest,
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  }

  return {
    success: true,
    quest,
    error: null,
  };
}

export async function runQuestCode(webpackRequire: WebpackRequire): Promise<void> {
  const discordWindow = window as NewWindowI;
  const version = discordWindow.__QUEST_VERSION ?? "unknown";

  try {
    delete discordWindow.__QUEST_VERSION;
  } catch {
    // Nothing to do if the property cannot be removed.
  }

  if (discordWindow.__QUEST_RUNNING) {
    console.warn("[QuestFlow] Quest automation is already running.");
    return;
  }

  discordWindow.__QUEST_RUNNING = true;

  try {
    console.info(`[QuestFlow] Initializing... (v${version})`);

    let stores: QuestStores;
    try {
      stores = await withRetry(() => loadStores(webpackRequire));
    } catch (error) {
      console.error(
        "[QuestFlow] Required Discord modules were not found.",
        error,
      );
      return;
    }

    setMessageAccountId(stores.accountId ?? null);

    const activeQuests = getActiveQuests(stores.questsStore);

    if (activeQuests.length === 0) {
      console.info(
        "[QuestFlow] You don't have any uncompleted active quests!",
      );
      return;
    }

    const questStates: QuestStateI[] = [];

    for (const quest of activeQuests) {
      try {
        questStates.push(initializeQuestState(quest));
      } catch (error) {
        console.error(
          `[QuestFlow] Failed to initialize quest ${quest.id}.`,
          error,
        );
      }
    }

    if (questStates.length === 0) {
      console.warn("[QuestFlow] No supported active quests could be initialized.");
      return;
    }

    sendUpdate(
      "QUEST_LIST",
      questStates.map(state => ({
        id: state.quest.id,
        name: state.questName,
        taskType: state.taskType,
        progress: Math.floor(state.currentProgress),
        target: state.secondsNeeded,
        completed: state.completed,
      })),
    );

    // Run the processes in parallel
    console.group("[QuestFlow] Running Quests");
    const questResultsPromise = Promise.all(
      questStates
        .filter(state => !state.completed)
        .map((state, idx) => {
          console.info(`[${idx + 1}] Quest <${state.quest.id}>: ${state.questName}`);
          return processQuest(state, stores);
        })
    );
    console.groupEnd();
    const questResults = await questResultsPromise;

    // Get total success and failed quests
    const totalSuccess = questResults.filter(res => res.success).length;
    const totalFailed = questResults.length - totalSuccess;

    // Quest results
    console.groupCollapsed(
      `[QuestFlow] Quest Results | ${totalSuccess} Success : ${totalFailed} Failed`
    );
    questResults.forEach((result, idx) => {
      console.info(
        `[${idx + 1}] Quest <${result.quest.id}>: ${result.success ? '✓ Success' : '✕ Failed'}`
      );
      if (!result.success) console.error("  >", result.error);
    });
    console.groupEnd();
  } catch (error) {
    console.error("[QuestFlow] Unexpected error during quest automation.", error);
  } finally {
    discordWindow.__QUEST_RUNNING = false;
  }
}
