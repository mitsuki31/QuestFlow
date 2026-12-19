import type { NewWindowI } from "../types";
import { isDiscordPageUrl } from "../utils";

const SUCCESS = !0, FAIL = !1;

chrome.runtime.onInstalled.addListener(() => {
  console.info("QuestFlow extension installed");
});

chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
  const manifest = chrome.runtime.getManifest();

  // :: getVersion
  if (request.action === "getVersion") {
    sendResponse({ version: manifest.version });
    return SUCCESS;
  }

  // :: resolveQuestAccount
  if (request.action === "resolveQuestAccount") {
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

  // :: executeQuestCode
  if (request.action === "executeQuestCode") {
    if (sender.tab?.id != null) {
      const tabId = sender.tab.id;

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
    } else {
      console.error("No tab ID found:", sender);
      sendResponse({ success: false, error: "No tab ID found" });

      return FAIL;
    }
  }

  return SUCCESS;
});
