import { isDiscordSnowflake } from "./account";
import type { QuestI, QuestMessage, TaskType } from "../types";

let currentAccountId: string | null = null;

export function setMessageAccountId(accountId: string | null): void {
  currentAccountId = isDiscordSnowflake(accountId) ? accountId : null;
}

export function sendUpdate(
  type: QuestMessage["type"],
  data: unknown,
): void {
  const message: QuestMessage = {
    prefix: "DISCORD_QUEST_COMPLETER",
    type,
    data,
  };

  if (currentAccountId !== null) message.accountId = currentAccountId;

  window.postMessage(message, "*");
}

export function notifyUI(
  quest: QuestI,
  taskType: TaskType,
  progress: number,
  target: number,
  completed: boolean,
): void {
  sendUpdate("QUEST_UPDATE", {
    id: quest.id,
    name: quest.config?.messages?.questName ?? quest.id,
    taskType,
    progress,
    target,
    completed,
  });
}
