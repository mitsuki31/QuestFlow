import { QUEST_HEARTBEAT_MIN_SPACING } from "../../constants";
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
import { questUrl, sleep } from "../../utils";
import { getChannelId } from "./state";

export type StepResult =
  | { ok: true }
  | { ok: false; retryable: boolean; retryAfterMs?: number | undefined; error: Error };

const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 409, 410]);

let heartbeatQueue: Promise<void> = Promise.resolve();
let lastHeartbeatAt = 0;

async function scheduleHeartbeatRequest<T>(fn: () => Promise<T>): Promise<T> {
  const run = heartbeatQueue.then(async () => {
    const elapsed = Date.now() - lastHeartbeatAt;
    if (elapsed < QUEST_HEARTBEAT_MIN_SPACING) {
      await sleep(QUEST_HEARTBEAT_MIN_SPACING - elapsed);
    }

    try {
      return await fn();
    } finally {
      lastHeartbeatAt = Date.now();
    }
  });

  heartbeatQueue = run.then(
    () => undefined,
    () => undefined,
  );

  return run;
}

function parseRetryAfterMs(err: Record<string, any>): number | undefined {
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

function classifyStepError(error: unknown, context: string): StepResult {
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

function buildHeartbeatBody(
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

    const apiModule = findModule<Record<string, unknown>>(
      webpackRequire, (value): value is Record<string, unknown> =>
        (value as any)?.Bo?.get || (value as any)?.tn?.get,
    );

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
    console.error(
      "[QuestFlow] Failed to load Discord modules.",
      error,
    );

    return null;
  }
}

export async function processVideoStep(
  state: QuestStateI,
  api: DiscordApi,
): Promise<StepResult> {
  const { quest, secondsNeeded, currentProgress } = state;

  const nextTime = Math.min(
    secondsNeeded,
    currentProgress + 1 + Math.random(),
  );

  try {
    const response = await api.post({
      url: questUrl("video_progress", quest.id),
      body: { timestamp: nextTime },
    });

    state.currentProgress = nextTime;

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
        await api.post({
          url: questUrl("video_progress", quest.id),
          body: { timestamp: secondsNeeded },
        });
      } catch (finalError) {
        console.warn(
          `[QuestFlow] Final video progress update failed for ${quest.id}.`,
          finalError,
        );
      }
    }

    notifyUI(quest, state.taskType, secondsNeeded, secondsNeeded, true);
    return { ok: true };
  } catch (error) {
    console.error(
      `[QuestFlow] Video progress failed for ${quest.id}.`,
      error,
    );

    return classifyStepError(error, `Video progress failed for ${quest.id}`);
  }
}

export async function processHeartbeatStep(
  state: QuestStateI,
  stores: QuestStores,
): Promise<StepResult> {
  const { api } = stores;
  const { quest, taskType, secondsNeeded } = state;

  if (taskType === "PLAY_ON_DESKTOP" && !state.applicationId) {
    const error = new Error(`Missing application ID for ${quest.id} (${taskType}).`);
    console.error(`[QuestFlow] ${error.message}`);
    return {
      ok: false,
      retryable: false,
      error,
    };
  }

  try {
    const response = await scheduleHeartbeatRequest(() =>
      api.post({
        url: questUrl("heartbeat", quest.id),
        body: buildHeartbeatBody(state, stores, false),
      }),
    );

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
      await scheduleHeartbeatRequest(() =>
        api.post({
          url: questUrl("heartbeat", quest.id),
          body: buildHeartbeatBody(state, stores, true),
        }),
      );
    } catch (terminalError) {
      console.warn(
        `[QuestFlow] Terminal heartbeat failed for ${quest.id}.`,
        terminalError,
      );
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
    console.error(
      `[QuestFlow] Heartbeat failed for ${quest.id}.`,
      error,
    );

    return classifyStepError(error, `Heartbeat failed for ${quest.id}`);
  }
}
