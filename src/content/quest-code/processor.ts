import { QUEST_HEARTBEAT_MIN_SPACING, QUEST_VIDEO_INTERVAL_MIN } from "../../constants";
import type {
  ChannelStore,
  DiscordApi,
  GuildChannelStore,
  QuestStores,
  QuestScoreI,
  WebpackRequire,
  QuestStateI,
} from "../../types";
import { findModule } from "../../discord/modules";
import { getCurrentAccountId } from "../../discord/current-user";
import { notifyUI } from "../../shared/messaging";
import { logger, questUrl, sleep } from "../../utils";
import { getChannelId } from "./state";

export function isApiModule(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;

  const record = value as Record<string, unknown>;
  return (
    Object.prototype.hasOwnProperty.call(record, "get")
    && typeof record.get === "function"
    && Object.prototype.hasOwnProperty.call(record, "post")
    && typeof record.post === "function"
  );
}

export type StepResult =
  | { ok: true }
  | { ok: false; retryable: boolean; retryAfterMs?: number; error: Error };

const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 409, 410]);

export const HEARTBEAT_REQUEST_TIMEOUT = 30_000;

// ponytail: keys are stream/application IDs, bounded by the quests in one page session.
// Add eviction (delete when the chain settles) only if long-lived sessions ever grow this.
const heartbeatQueues = new Map<string, Promise<unknown>>();
const lastHeartbeatAt = new Map<string, number>();

export async function scheduleHeartbeatRequest<T>(
  fn: () => Promise<T>,
  key: string,
  timeoutMs: number = HEARTBEAT_REQUEST_TIMEOUT,
): Promise<T> {
  const run = (heartbeatQueues.get(key) ?? Promise.resolve()).then(async () => {
    const elapsed = Date.now() - (lastHeartbeatAt.get(key) ?? 0);
    if (elapsed < QUEST_HEARTBEAT_MIN_SPACING) {
      await sleep(QUEST_HEARTBEAT_MIN_SPACING - elapsed);
    }

    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      return await Promise.race([
        fn(),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => {
            logger.warn(
              `Heartbeat request for ${key} timed out after ${timeoutMs}ms; pending request abandoned.`,
            );
            reject(new Error("Heartbeat request timed out"));
          }, timeoutMs);
        }),
      ]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      lastHeartbeatAt.set(key, Date.now());
    }
  });

  heartbeatQueues.set(
    key,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );

  return run;
}

export function parseRetryAfterMs(err: Record<string, any>): number | undefined {
  const raw =
    err.body?.retry_after
    ?? err.body?.retryAfter
    ?? err.retry_after
    ?? err.retryAfter;

  const seconds = typeof raw === "number" ? raw : Number(raw);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.ceil(seconds * 1000);
  }

  return undefined;
}

export function classifyStepError(error: unknown, context: string): StepResult {
  const errObj = (typeof error === "object" && error !== null ? error : {}) as Record<string, any>;
  const status = typeof errObj.status === "number" ? errObj.status : undefined;
  const apiMessage =
    typeof errObj.body?.message === "string"
      ? errObj.body.message
      : error instanceof Error
        ? error.message
        : String(error);

  const formattedError = new Error(
    status != null ? `${context} (HTTP ${status}: ${apiMessage})` : `${context}: ${apiMessage}`,
  );

  if (status === 429) {
    const serverWait = parseRetryAfterMs(errObj) ?? 5_000;
    return {
      ok: false,
      retryable: true,
      retryAfterMs: Math.max(2_000, serverWait) + 500 + Math.random() * 1_000,
      error: formattedError,
    };
  }

  if (status != null && NON_RETRYABLE_STATUSES.has(status)) {
    return {
      ok: false,
      retryable: false,
      error: formattedError,
    };
  }

  return {
    ok: false,
    retryable: true,
    error: formattedError,
  };
}

/** Spacing key: the Discord rate-limit identity, not the quest. */
function heartbeatKey(body: Record<string, unknown>, fallback: string): string {
  return String(body.stream_key ?? body.application_id ?? fallback);
}

export function buildHeartbeatBody(
  state: QuestStateI,
  stores: QuestStores,
  terminal: boolean,
): Record<string, unknown> {
  if (state.taskType === "PLAY_ON_DESKTOP") {
    return {
      application_id: state.applicationId,
      terminal,
    };
  }

  state.channelId ??= getChannelId(
    state.quest,
    stores.channelStore,
    stores.guildChannelStore,
  );

  const body: Record<string, unknown> = {
    stream_key: `call:${state.channelId}:1`,
    terminal,
  };

  if (state.applicationId) {
    body.application_id = state.applicationId;
  }

  return body;
}

export function loadStores(webpackRequire: WebpackRequire): QuestStores | null {
  try {
    const questsStore = findModule<QuestScoreI>(
      webpackRequire, (value): value is QuestScoreI =>
        (value as any)?.__proto__?.getQuest,
    );

    const channelStore = findModule<ChannelStore>(
      webpackRequire, (value): value is ChannelStore =>
        (value as any)?.__proto__?.getAllThreadsForParent,
    );

    const guildChannelStore = findModule<GuildChannelStore>(
      webpackRequire, (value): value is GuildChannelStore =>
        (value as any)?.getSFWDefaultChannel,
    );

    // Fast path: Discord's Bo/tn-shaped API module wrapper.
    let apiModule = findModule<Record<string, unknown>>(
      webpackRequire,
      (value): value is Record<string, unknown> =>
        (value as any)?.Bo?.get || (value as any)?.tn?.get,
    );

    // Fallback: shape-based discovery for renamed or inlined API modules
    // whose exports directly expose get/post/del-style functions.
    if (!apiModule) {
      apiModule = findModule(webpackRequire, isApiModule);
    }

    if (!questsStore || !apiModule) return null;

    const api = (
      apiModule.Bo
        || apiModule.tn
        || apiModule
    ) as DiscordApi;

    const accountId = getCurrentAccountId(webpackRequire);

    return {
      questsStore,
      channelStore: channelStore ?? undefined,
      guildChannelStore: guildChannelStore ?? undefined,
      api: api,
      ...(accountId !== null ? { accountId } : {}),
    } satisfies QuestStores;
  } catch (error) {
    logger.error("Failed to load Discord modules.", error);

    return null;
  }
}

export async function processVideoStep(
  state: QuestStateI,
  api: DiscordApi,
  /** ms since the last video-progress POST for this quest; defaults to one cadence. */
  lastVideoAtMs?: number,
  attempt: number = 1,
): Promise<StepResult> {
  const { quest, secondsNeeded, currentProgress } = state;

  // Guard: a degenerate target must never "complete" a quest without a real
  // POST (e.g. secondsNeeded 0 satisfies currentProgress >= secondsNeeded).
  if (!Number.isFinite(secondsNeeded) || secondsNeeded <= 0) {
    const error = new Error(
      `Invalid video target duration ${secondsNeeded} for quest ${quest.id}.`,
    );
    logger.warn(error.message);
    return { ok: false, retryable: false, error };
  }

  const elapsedMs = lastVideoAtMs != null ? Math.max(0, Date.now() - lastVideoAtMs) : QUEST_VIDEO_INTERVAL_MIN;
  // Honest timestamp delta: real elapsed seconds since the last POST, ±1 s jitter,
  // clamped at 0 so sub-second elapsed can never rewind progress below currentProgress.
  const progressDelta = Math.max(0, elapsedMs / 1000 + (Math.random() * 2 - 1));

  const nextTime = Math.min(
    secondsNeeded,
    currentProgress + progressDelta,
  );

  try {
    logger.debug(`POST ${questUrl("video_progress", quest.id)}`, {
      questId: quest.id,
      attempt,
    });
    const response = await api.post({
      url: questUrl("video_progress", quest.id),
      body: { timestamp: nextTime },
    });

    state.currentProgress = nextTime;
    state.lastResponse = response.body;

    logger.debug("Response", {
      questId: quest.id,
      status: response.body ? "ok" : "empty",
      progress: state.currentProgress,
    });

    const completed = response.body?.completed_at != null
      || state.currentProgress >= secondsNeeded;

    if (!completed) {
      notifyUI(
        quest,
        state.taskType,
        Math.floor(state.currentProgress),
        secondsNeeded,
        false,
      );
      return { ok: true };
    }

    state.currentProgress = secondsNeeded;
    state.completed = true;

    if (nextTime < secondsNeeded) {
      try {
        logger.debug(`POST ${questUrl("video_progress", quest.id)}`, {
          questId: quest.id,
          attempt,
        });
        const finalResponse = await api.post({
          url: questUrl("video_progress", quest.id),
          body: { timestamp: secondsNeeded },
        });
        state.lastResponse = finalResponse.body;

        logger.debug("Response", {
          questId: quest.id,
          status: finalResponse.body ? "ok" : "empty",
          progress: state.currentProgress,
        });
      } catch (finalError) {
        logger.warn(`Final video progress update failed for ${quest.id}.`, finalError);
      }
    }

    notifyUI(quest, state.taskType, secondsNeeded, secondsNeeded, true);
    return { ok: true };
  } catch (error) {
    logger.error(`Video progress failed for ${quest.id}.`, error);

    return classifyStepError(error, `Video progress failed for ${quest.id}`);
  }
}

export async function processHeartbeatStep(
  state: QuestStateI,
  stores: QuestStores,
  attempt: number = 1,
): Promise<StepResult> {
  const { api } = stores;
  const { quest, taskType, secondsNeeded } = state;

  if (taskType === "PLAY_ON_DESKTOP" && !state.applicationId) {
    const error = new Error(`Missing application ID for ${quest.id} (${taskType}).`);
    logger.error(error.message);
    return {
      ok: false,
      retryable: false,
      error,
    };
  }

  try {
    const body = buildHeartbeatBody(state, stores, false);
    logger.debug(`POST ${questUrl("heartbeat", quest.id)}`, {
      questId: quest.id,
      attempt,
    });
    const response = await scheduleHeartbeatRequest(
      () => api.post({ url: questUrl("heartbeat", quest.id), body }),
      heartbeatKey(body, quest.id),
    );

    state.lastResponse = response.body;

    logger.debug("Response", {
      questId: quest.id,
      status: response.body ? "ok" : "empty",
      progress: state.currentProgress,
    });

    const rawProgress =
      response.body?.progress?.[taskType]?.value
        ?? response.body?.stream_progress_seconds
        ?? state.currentProgress;

    const serverProgress = Number(rawProgress);
    if (Number.isFinite(serverProgress)) {
      state.currentProgress = serverProgress;
    }

    const completed =
      response.body?.completed_at != null
        || state.currentProgress >= secondsNeeded;

    if (!completed) {
      notifyUI(
        quest,
        taskType,
        Math.floor(state.currentProgress),
        secondsNeeded,
        false,
      );
      return { ok: true };
    }

    state.currentProgress = secondsNeeded;
    state.completed = true;

    try {
      const terminalBody = buildHeartbeatBody(state, stores, true);
      logger.debug(`POST ${questUrl("heartbeat", quest.id)}`, {
        questId: quest.id,
        attempt,
      });
      const terminalResponse = await scheduleHeartbeatRequest(
        () => api.post({ url: questUrl("heartbeat", quest.id), body: terminalBody }),
        heartbeatKey(terminalBody, quest.id),
      );
      state.lastResponse = terminalResponse.body;

      logger.debug("Response", {
        questId: quest.id,
        status: terminalResponse.body ? "ok" : "empty",
        progress: state.currentProgress,
      });
    } catch (terminalError) {
      logger.warn(`Terminal heartbeat failed for ${quest.id}.`, terminalError);
    }

    notifyUI(
      quest,
      taskType,
      secondsNeeded,
      secondsNeeded,
      true,
    );

    return { ok: true };
  } catch (error) {
    logger.error(`Heartbeat failed for ${quest.id}.`, error);

    return classifyStepError(error, `Heartbeat failed for ${quest.id}`);
  }
}
