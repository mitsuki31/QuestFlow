import { waitForCurrentAccountId } from "../discord/current-user";
import { waitForWebpack } from "../discord/webpack";
import { sendUpdate } from "../shared/messaging";

async function resolveAccount(): Promise<void> {
  try {
    const webpack = await waitForWebpack();
    const accountId = webpack
      ? await waitForCurrentAccountId(webpack)
      : null;
    sendUpdate("QUEST_ACCOUNT", { accountId });
  } catch (error) {
    console.error("[QuestFlow] Failed to resolve Discord account.", error);
    sendUpdate("QUEST_ACCOUNT", { accountId: null });
  }
}

void resolveAccount();
