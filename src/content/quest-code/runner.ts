import {
  QUEST_HEARTBEAT_INTERVAL,
  QUEST_HEARTBEAT_JITTER,
  QUEST_MAX_CONCURRENCY,
  QUEST_MAX_STALL_CHECKS,
  QUEST_REQUEST_STAGGER_MS,
  QUEST_RETRY_BASE_DELAY,
  QUEST_RETRY_MAX_ATTEMPTS,
  QUEST_RETRY_MAX_DELAY,
  QUEST_STALL_NO_PROGRESS_MS,
  QUEST_VIDEO_INTERVAL_MIN,
  QUEST_VIDEO_INTERVAL_JITTER,
} from "../../constants";
import { flushLogs } from "../../shared/logging";
import { sendUpdate, setMessageAccountId } from "../../shared/messaging";
import { sleep, withRetry, logger, TaskQueue } from "../../utils";
import { loadStores, processVideoStep, processHeartbeatStep } from "./processor";
import { getActiveQuests, initializeQuestState } from "./state";
import type { WebpackRequire, NewWindowI, QuestI, QuestStateI, QuestStores } from "../../types";

type QuestOutcome = "completed" | "failed" | "stalled";

type QuestResult = {
  success: boolean;
  outcome: QuestOutcome;
  quest: {
    id: QuestStateI["quest"]["id"];
    name: QuestStateI["questName"];
  };
  error: Error | null;
};

export interface StallState {
  lastProgress: number;
  lastProgressAt: number;
  stalledChecks: number;
}

export function createStallState(progress: number, now: number): StallState {
  return { lastProgress: progress, lastProgressAt: now, stalledChecks: 0 };
}

/**
 * Records a completed step's progress and reports whether the quest stalled.
 * Stalls when too many consecutive steps made no progress or the no-progress
 * window elapsed. Mutates `stall`.
 */
export function recordStallCheck(stall: StallState, progress: number, now: number): boolean {
  if (progress !== stall.lastProgress) {
    stall.lastProgress = progress;
    stall.lastProgressAt = now;
    stall.stalledChecks = 0;
    return false;
  }

  stall.stalledChecks++;

  return (
    stall.stalledChecks >= QUEST_MAX_STALL_CHECKS
    || now - stall.lastProgressAt >= QUEST_STALL_NO_PROGRESS_MS
  );
}

function isStalledError(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { stalled?: unknown }).stalled === true;
}

export async function processQuest(
  state: QuestStateI,
  stores: QuestStores,
): Promise<QuestResult> {
  const quest = {
    id: state.quest.id,
    name: state.questName,
  };

  const stall = createStallState(state.currentProgress, Date.now());
  let attempts = 0;
  let lastVideoAt: number | null = null;

  while (!state.completed) {
    const isVideo = state.taskType.startsWith("WATCH_VIDEO");

    try {
      const result = isVideo
        ? await processVideoStep(
            state,
            stores.api,
            lastVideoAt ?? Date.now() - QUEST_VIDEO_INTERVAL_MIN,
            attempts + 1,
          )
        : await processHeartbeatStep(state, stores, attempts + 1);

      if (isVideo) lastVideoAt = Date.now();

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
        const now = Date.now();

        if (recordStallCheck(stall, state.currentProgress, now)) {
          const stallError = new Error(
            `Quest stalled: no progress for ${now - stall.lastProgressAt}ms `
            + `over ${stall.stalledChecks} steps on quest ID: ${state.quest.id}`,
          ) as Error & { stalled: true };
          stallError.stalled = true;
          logger.warn(
            `Quest ${state.quest.id} stalled — last progress ${state.currentProgress}/${state.secondsNeeded}`,
            { lastResponse: state.lastResponse },
          );
          throw stallError;
        }

        const sleepTime = isVideo
          ? QUEST_VIDEO_INTERVAL_MIN + Math.random() * QUEST_VIDEO_INTERVAL_JITTER
          : QUEST_HEARTBEAT_INTERVAL + Math.random() * QUEST_HEARTBEAT_JITTER;

        await sleep(sleepTime);
      }
    } catch (err: unknown) {
      return {
        success: false,
        outcome: isStalledError(err) ? "stalled" : "failed",
        quest,
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  }

  return {
    success: true,
    outcome: "completed",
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
    logger.warn("Quest automation is already running.");
    return;
  }

  discordWindow.__QUEST_RUNNING = true;

  try {
    logger.info(`Initializing... (v${version})`);

    let stores: QuestStores;
    try {
      stores = await withRetry(() => loadStores(webpackRequire));
    } catch (error) {
      logger.error("Required Discord modules were not found.", error);
      return;
    }

    setMessageAccountId(stores.accountId ?? null);

    let activeQuests: QuestI[];
    try {
      activeQuests = getActiveQuests(stores.questsStore);
    } catch (error) {
      logger.error("Failed to read quest store.", error);
      return;
    }

    if (activeQuests.length === 0) {
      logger.info("You don't have any uncompleted active quests!");
      return;
    }

    const questStates: QuestStateI[] = [];

    for (const quest of activeQuests) {
      try {
        questStates.push(initializeQuestState(quest));
      } catch (error) {
        logger.error(`Failed to initialize quest ${quest.id}.`, error);
      }
    }

    if (questStates.length === 0) {
      logger.warn("No supported active quests could be initialized.");
      return;
    }

    const toRun = questStates.filter(state => !state.completed);

    sendUpdate(
      "QUEST_LIST",
      toRun.map(state => ({
        id: state.quest.id,
        name: state.questName,
        taskType: state.taskType,
        progress: Math.floor(state.currentProgress),
        target: state.secondsNeeded,
        completed: state.completed,
        status: "queued",
      })),
    );

    const queue = new TaskQueue<QuestResult>(QUEST_MAX_CONCURRENCY);
    const questResults: QuestResult[] = [];

    for (const state of toRun) {
      logger.info(`Quest <${state.quest.id}>: ${state.questName}`);

      queue.enqueue(async () => {
        logger.info(`Starting quest <${state.quest.id}>: ${state.questName}`);

        sendUpdate("QUEST_UPDATE", {
          id: state.quest.id,
          name: state.questName,
          taskType: state.taskType,
          progress: Math.floor(state.currentProgress),
          target: state.secondsNeeded,
          completed: state.completed,
          status: "running",
        });

        const result = await processQuest(state, stores);
        questResults.push(result);

        sendUpdate("QUEST_UPDATE", {
          id: result.quest.id,
          name: result.quest.name,
          completed: result.success,
          status: result.outcome,
        });
        await flushLogs(logger);

        return result;
      });

      // Stagger quest starts so quests don't begin their first POSTs in
      // lockstep. Never await enqueue() itself.
      await sleep(QUEST_REQUEST_STAGGER_MS);
    }

    await queue.awaitDrain();

    // Get total success and failed quests
    const totalSuccess = questResults.filter(res => res.success).length;
    const totalFailed = questResults.length - totalSuccess;

    // Quest results
    questResults.forEach((result, idx) => {
      logger.info(
        `[${idx + 1}] Quest <${result.quest.id}>: ${result.success ? "Success" : "Failed"}`,
      );
      if (!result.success) logger.error(`Quest ${result.quest.id} failed`, result.error);
    });

    // Flush after the summary so result lines reach the panel.
    await flushLogs(logger);
  } catch (error) {
    logger.error("Unexpected error during quest automation.", error);
    await flushLogs(logger);
  } finally {
    discordWindow.__QUEST_RUNNING = false;
  }
}
