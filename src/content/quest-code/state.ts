import { SUPPORTED_TASKS } from "../../constants";
import { logger } from "../../utils/logger";
import type {
  ChannelStore,
  GuildChannelStore,
  QuestScoreI,
  QuestI,
  QuestStateI,
  QuestTaskConfig,
  TaskType,
} from "../../types";

/** Quest IDs already warned about for an unparseable `expiresAt`. */
const invalidExpiryWarned = new Set<string>();

export function getTaskConfig(quest: QuestI): QuestTaskConfig | undefined {
  const config = quest?.config;
  if (!config) return undefined;

  const v2 = config.taskConfigV2;
  if (v2?.tasks && Object.keys(v2.tasks).length > 0) {
    return v2;
  }
  return config.taskConfig ?? v2;
}

export function getApplicationId(
  quest: QuestI,
  taskType: TaskType,
): string | undefined {
  const taskConfig = getTaskConfig(quest);
  const taskData = taskConfig?.tasks[taskType];

  return taskData?.applications?.[0]?.id ?? quest?.config?.application?.id;
}

export function getActiveQuests(questsStore: QuestScoreI): QuestI[] {
  return [...questsStore.quests.values()].filter(quest => {
    const config = quest?.config;
    if (!config) return false;

    const { userStatus } = quest;

    const expiresAt = new Date(config.expiresAt).getTime();
    const isExpired = expiresAt <= Date.now();

    // An unparseable expiry compares false, so the quest stays active; warn once.
    if (Number.isNaN(expiresAt) && !invalidExpiryWarned.has(quest.id)) {
      invalidExpiryWarned.add(quest.id);
      logger.warn(`Quest ${quest.id} has an invalid expiry date; treating as not expired.`);
    }

    const isCompleted = userStatus?.completedAt != null;
    const isEnrolled = userStatus?.enrolledAt != null;

    const suspendedUntil = userStatus?.questAccessSuspendedUntil;
    if (suspendedUntil != null) {
      const until = new Date(suspendedUntil as string | number | Date).getTime();
      // Invalid dates compare false, i.e. not suspended.
      if (until > Date.now()) return false;
    }

    const taskConfig = getTaskConfig(quest);
    if (!taskConfig) return false;

    const hasSupportedTask = SUPPORTED_TASKS.some(
      type => taskConfig.tasks[type] != null,
    );

    return (
      isEnrolled
        && !isCompleted
        && !isExpired
        && hasSupportedTask
    );
  });
}

export function getChannelId(
  quest: QuestI,
  channelStore?: ChannelStore,
  guildChannelStore?: GuildChannelStore,
): string {
  const privateChannel = channelStore?.getSortedPrivateChannels()?.[0];

  if (privateChannel?.id) {
    return privateChannel.id;
  }

  if (guildChannelStore) {
    const guilds = Object.values(
      guildChannelStore.getAllGuilds(),
    );

    for (const guild of guilds) {
      const voiceChannel = guild.VOCAL?.[0]?.channel;
      if (voiceChannel?.id) return voiceChannel.id;
    }
  }

  return quest.id;
}


export function initializeQuestState(quest: QuestI): QuestStateI {
  const taskConfig = getTaskConfig(quest);
  if (!taskConfig) {
    throw new Error(`Quest ${quest.id} has no task configuration.`);
  }

  const taskType = SUPPORTED_TASKS.find(
    type => taskConfig.tasks[type] != null,
  );

  if (!taskType) {
    throw new Error(`Quest ${quest.id} has no supported task.`);
  }

  const taskData = taskConfig.tasks[taskType];
  const applicationId = taskData?.applications?.[0]?.id ?? quest.config.application?.id;
  if (taskType === "PLAY_ON_DESKTOP" && !applicationId) {
    throw new Error(`Quest ${quest.id} is missing application ID for ${taskType}.`);
  }

  const secondsNeeded = Number(taskData?.target ?? 0);
  if (!Number.isFinite(secondsNeeded) || secondsNeeded <= 0) {
    throw new Error(`Quest ${quest.id} has invalid target duration for ${taskType}.`);
  }

  const rawProgress = Number(
    quest.userStatus?.progress?.[taskType]?.value
      ?? quest.userStatus?.streamProgressSeconds
      ?? 0,
  );
  const currentProgress = Number.isFinite(rawProgress) ? rawProgress : 0;

  return {
    quest,
    taskType,
    applicationId,
    secondsNeeded,
    currentProgress,
    completed: currentProgress >= secondsNeeded,
    enrolledAt: new Date(
      quest.userStatus?.enrolledAt ?? Date.now(),
    ).getTime(),
    questName: quest.config.messages?.questName ?? quest.id,
  } satisfies QuestStateI;
}
