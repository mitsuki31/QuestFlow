import { createQuestButton } from "./button";
import { isQuestHome, isQuestHomeOrQuests } from "./navigation";
import { initPanel } from "./panel";
import { reinitialize } from "./lifecycle";

let previousUrl = window.location.href;
let previousIsQuestHome = isQuestHomeOrQuests();
let routeObserver: MutationObserver | null = null;

export function watchRouteChanges(): void {
  previousUrl = window.location.href;
  previousIsQuestHome = isQuestHomeOrQuests();

  routeObserver?.disconnect();

  routeObserver = new MutationObserver(() => {
    const currentUrl = window.location.href;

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
  const currentUrl = window.location.href;

  if (currentUrl === previousUrl) return;

  previousUrl = currentUrl;
  handleRouteChange();
}

export function handleRouteChange(): void {
  const nowIsQuestHome = isQuestHomeOrQuests();
  const returningToQuests = !previousIsQuestHome && nowIsQuestHome;

  previousIsQuestHome = nowIsQuestHome;

  if (returningToQuests) {
    console.info("[QuestFlow] Navigated back to quest-home, re-initializing...");
    reinitialize();
    return;
  }

  createQuestButton();
  if (isQuestHome()) initPanel();
}
