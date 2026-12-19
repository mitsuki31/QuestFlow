import { isDiscordSnowflake } from "../../shared/account";
import { logger } from "../../utils";
import { questState } from "./state";
import type { QuestListItem, SupportedQuestMessage } from "../../types";

export function handleQuestMessage(
  message: SupportedQuestMessage,
): void {
  switch (message.type) {
    case "QUEST_ACCOUNT": {
      if (message.data.accountId === null) {
        logger.warn("Quest account detection failed.");
        questState.setQuestHistoryUnavailable();
      } else {
        questState.setQuestAccount(message.data.accountId);
      }
      break;
    }

    case "QUEST_LIST": {
      logger.info("Quest list received.", { count: message.data.length });
      questState.replaceQuests(message.data, message.accountId);
      break;
    }

    case "QUEST_UPDATE": {
      logger.debug("Quest update.", {
        id: message.data.id,
        progress: message.data.progress,
        target: message.data.target,
      });
      const existing = questState.getState().quests.get(message.data.id);
      const nextQuest = { ...message.data };
      const taskType = message.data.taskType ?? existing?.taskType;
      if (taskType !== undefined) nextQuest.taskType = taskType;
      questState.upsertQuest(nextQuest, message.accountId);
      break;
    }

    case "QUEST_LOG": {
      const entries = Array.isArray(message.data) ? message.data : [];
      logger.appendEntries(entries.slice(0, 200));
      break;
    }
  }
}

function isQuestListItem(value: unknown): value is QuestListItem {
  if (typeof value !== "object" || value === null) return false;
  const quest = value as Partial<QuestListItem>;
  return (
    typeof quest.id === "string"
    && quest.id.length > 0
    && typeof quest.name === "string"
    && typeof quest.progress === "number"
    && Number.isFinite(quest.progress)
    && typeof quest.target === "number"
    && Number.isFinite(quest.target)
    && typeof quest.completed === "boolean"
    && (quest.taskType === undefined || typeof quest.taskType === "string")
  );
}

function isQuestAccountData(
  value: unknown,
): value is { accountId: string | null; } {
  if (typeof value !== "object" || value === null) return false;
  const data = value as { accountId?: unknown; };
  return data.accountId === null || isDiscordSnowflake(data.accountId);
}

export function isQuestMessage(
  value: unknown,
): value is SupportedQuestMessage {
  if (typeof value !== "object" || value === null) return false;

  const message = value as {
    prefix?: unknown;
    type?: unknown;
    data?: unknown;
    accountId?: unknown;
  };

  if (message.prefix !== "DISCORD_QUEST_COMPLETER") return false;
  if (
    message.accountId !== undefined
    && !isDiscordSnowflake(message.accountId)
  ) return false;

  if (message.type === "QUEST_ACCOUNT") {
    return isQuestAccountData(message.data);
  }

  if (message.type === "QUEST_LIST") {
    return Array.isArray(message.data) && message.data.every(isQuestListItem);
  }

  if (message.type === "QUEST_UPDATE") {
    return isQuestListItem(message.data);
  }

  if (message.type === "QUEST_LOG") {
    return (
      Array.isArray(message.data) &&
      message.data.every(
        (entry: unknown) => {
          if (typeof entry !== "object" || entry === null) return false;
          const e = entry as { level?: unknown; message?: unknown; timestamp?: unknown };
          return (
            typeof e.level === "string"
            && typeof e.message === "string"
            && typeof e.timestamp === "number"
          );
        },
      )
    );
  }

  return false;
}

export function handleWindowMessage(event: MessageEvent): void {
  if (event.source !== window || !isQuestMessage(event.data)) {
    return;
  }

  handleQuestMessage(event.data);
}
