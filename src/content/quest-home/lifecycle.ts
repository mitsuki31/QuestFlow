import { createQuestButton, destroyQuestButton } from "./button";
import { getQuestControls } from "./dom";
import { handleWindowMessage } from "./messages";
import { isQuestHomeOrQuests } from "./navigation";
import { destroyPanel, initPanel, togglePanel } from "./panel";
import { stopWatchingRouteChanges, watchRouteChanges } from "./route-watcher";
import { injectStyles, removeStyles } from "./styles";
import { ELECTRON_UA_VERSIONS } from "../../constants";

let isInitialized = false;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function onKeyDown(e: KeyboardEvent): void {
  if (!isQuestHomeOrQuests() || e.repeat || isEditableTarget(e.target)) return;
  if (e.altKey && e.key.toLowerCase() === "q" && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
    e.preventDefault();
    togglePanel();
  }
}

function checkVersionDrift(): void {
  const ua = navigator.userAgent;
  const chromeMatch = ua.match(/Chrome\/(\d+)/);
  const actualChrome = chromeMatch?.[1] ? parseInt(chromeMatch[1], 10) : 0;

  // In the isolated content-script world we see the real browser UA,
  // which has no Electron token. Only warn on Chrome major version drift.
  if (actualChrome > 0) {
    const chromeDrift = Math.abs(actualChrome - ELECTRON_UA_VERSIONS.chrome);
    if (chromeDrift >= 5) {
      console.warn(
        "[QuestFlow] Chrome version drift detected. " +
        `Expected Chrome ${ELECTRON_UA_VERSIONS.chrome}, got Chrome ${actualChrome}. ` +
        `Update ELECTRON_USER_AGENT in src/constants.ts.`
      );
    }
  }
}

export function removeElements(): void {
  destroyPanel();
  destroyQuestButton();
  getQuestControls()?.remove();
}

export function init(): void {
  if (isInitialized) return;
  isInitialized = true;
  injectStyles();
  createQuestButton();
  if (isQuestHomeOrQuests()) initPanel();
  watchRouteChanges();
  window.addEventListener("message", handleWindowMessage);
  keydownHandler = onKeyDown;
  document.addEventListener("keydown", keydownHandler);
  checkVersionDrift();
}

export function dispose(): void {
  if (!isInitialized) return;
  removeElements();
  stopWatchingRouteChanges();
  window.removeEventListener("message", handleWindowMessage);
  removeStyles();
  document.removeEventListener("keydown", onKeyDown);
  isInitialized = false;
}

export function reinitialize(): void {
  dispose();
  init();
}
