import { questState } from "./state";

let requestInFlight = false;

export function requestQuestAccount(): void {
  if (requestInFlight) return;

  if (
    typeof chrome === "undefined"
    || !chrome.runtime?.sendMessage
  ) {
    questState.setQuestHistoryUnavailable();
    return;
  }

  requestInFlight = true;
  try {
    chrome.runtime.sendMessage(
      { action: "resolveQuestAccount" },
      response => {
        requestInFlight = false;
        if (chrome.runtime.lastError || !response?.success) {
          questState.setQuestHistoryUnavailable();
        }
      },
    );
  } catch {
    requestInFlight = false;
    questState.setQuestHistoryUnavailable();
  }
}
