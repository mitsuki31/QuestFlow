import { createQuestButton } from "./button";
import { isQuestHome, isQuestHomeOrQuests } from "./navigation";
import { initPanel } from "./panel";
import { reinitialize } from "./lifecycle";

let previousUrl = window.location.href;
let previousIsQuestHome = isQuestHomeOrQuests();
let routeObserver: MutationObserver | null = null;

export function watchRouteChanges(): void {
  let currentUrl = window.location.href;

  routeObserver?.disconnect();

  routeObserver = new MutationObserver(() => {
    currentUrl = window.location.href;

    if (currentUrl === previousUrl) return;

    previousUrl = currentUrl;
    handleRouteChange();
  });

  if (document.body) {
    routeObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  // Also listen for popstate (browser back/forward)
  window.addEventListener("popstate", handlePopState);
}

export function stopWatchingRouteChanges(): void {
  routeObserver?.disconnect();
  routeObserver = null;
  window.removeEventListener("popstate", handlePopState);
}

function handlePopState(): void {
  handleRouteChange();
}

export function handleRouteChange(): void {
  const nowIsQuestHome = isQuestHomeOrQuests();

  if (!previousIsQuestHome && nowIsQuestHome) {
    console.log("[QuestFlow] Navigated back to quest-home, re-initializing...");
    reinitialize();
  }

  previousIsQuestHome = nowIsQuestHome;

  createQuestButton();
  if (isQuestHome()) initPanel();
}
