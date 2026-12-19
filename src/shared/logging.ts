import { sendUpdate } from "./messaging";
import type { QuestLogger } from "../utils";

export async function flushLogs(logger: QuestLogger): Promise<void> {
  const entries = logger.drainEntries();
  if (entries.length > 0) {
    sendUpdate("QUEST_LOG", entries);
  }
}
