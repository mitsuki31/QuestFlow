import { waitForWebpack } from "../discord/webpack";
import { flushLogs } from "../shared/logging";
import { logger } from "../utils";
import { runQuestCode } from "./quest-code/runner";

(async function () {
  try {
    const webpack = await waitForWebpack();
    if (webpack) await runQuestCode(webpack);
  } catch (error) {
    logger.error("Quest code failed to run.", error);
  } finally {
    try {
      await flushLogs(logger);
    } catch {
      // Best-effort flush; never let it become an unhandled rejection.
    }
  }
})();
