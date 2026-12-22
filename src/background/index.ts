import type { NewWindowI } from "../types";
import { isDiscordPageUrl } from "../utils";

const SUCCESS = !0, FAIL = !1;

chrome.runtime.onInstalled.addListener(() => {
  console.info("QuestFlow extension installed");
});

/**
 * QuestFlow background message contract.
 *
 * `sendResponse` is called exactly once per message. The listener returns
 * `SUCCESS` (`true`) when the response is sent asynchronously (or already sent
 * synchronously), and `FAIL` (`false`) for synchronous rejections.
 *
 * Actions:
 * - `getVersion`: sends `{ version }` (manifest version) synchronously and
 *   returns `SUCCESS`.
 * - `resolveQuestAccount`: rejects non-Discord tabs with
 *   `{ success: false, error: "Invalid Discord tab" }` and returns `FAIL`;
 *   otherwise injects `account-code.js` into the sender tab and returns
 *   `SUCCESS` while the injection settles to `{ success: true }` or
 *   `{ success: false, error }`.
 * - `executeQuestCode`: same response shape as `resolveQuestAccount`; stamps
 *   `window.__QUEST_VERSION`, then injects `quest-code.js`.
 * - any other action: sends `{ success: false, error: "Unknown action" }` and
 *   returns `FAIL`.
 */
chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
  const manifest = chrome.runtime.getManifest();

  switch (request.action) {
    case "getVersion": {
      sendResponse({ version: manifest.version });
      return SUCCESS;
    }

    case "resolveQuestAccount": {
      const tabId = sender.tab?.id;

      if (tabId == null || !isDiscordPageUrl(sender.tab?.url)) {
        sendResponse({ success: false, error: "Invalid Discord tab" });
        return FAIL;
      }

      chrome.scripting.executeScript({
        target: { tabId },
        files: ["account-code.js"],
        world: "MAIN",
      })
        .then(function () {
          sendResponse({ success: true });
        })
        .catch(function (error) {
          console.error("Error injecting account code:", error);
          sendResponse({ success: false, error: error.message });
        })
      ;

      return SUCCESS;
    }

    case "executeQuestCode": {
      const tabId = sender.tab?.id;

      if (tabId == null || !isDiscordPageUrl(sender.tab?.url)) {
        sendResponse({ success: false, error: "Invalid Discord tab" });
        return FAIL;
      }

      chrome.scripting.executeScript({
        target: { tabId },
        func: function (version) {
          (window as NewWindowI).__QUEST_VERSION = version;
        },
        args: [manifest.version],
        world: "MAIN"
      })
        .then(function () {
          return chrome.scripting.executeScript({
            target: { tabId },
            files: ["quest-code.js"],
            world: "MAIN"
          });
        })
        .then(function () {
          sendResponse({ success: true });
        })
        .catch(function (error) {
          console.error("Error injecting quest code:", error);
          sendResponse({ success: false, error: error.message });
        })
      ;

      return SUCCESS;
    }

    default: {
      sendResponse({ success: false, error: "Unknown action" });
      return FAIL;
    }
  }
});
