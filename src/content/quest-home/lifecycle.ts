import { createQuestButton, destroyQuestButton } from "./button";
import { getQuestControls } from "./dom";
import { handleWindowMessage } from "./messages";
import { isQuestHome } from "./navigation";
import { destroyPanel, initPanel, togglePanel } from "./panel";
import { stopWatchingRouteChanges, watchRouteChanges } from "./route-watcher";
import { injectStyles, removeStyles } from "./styles";
import { ELECTRON_UA_VERSIONS } from "../../constants";

let isInitialized = false;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;

function onKeyDown(e: KeyboardEvent): void {
  if (e.altKey && e.key === "q" && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
    e.preventDefault();
    togglePanel();
  }
}

function checkVersionDrift(): void {
  const ua = navigator.userAgent;
  const chromeMatch = ua.match(/Chrome\/(\d+)/);
  const electronMatch = ua.match(/Electron\/(\d+)/);
  const actualChrome = chromeMatch?.[1] ? parseInt(chromeMatch[1], 10) : 0;
  const actualElectron = electronMatch?.[1] ? parseInt(electronMatch[1], 10) : 0;

  const chromeDrift = Math.abs(actualChrome - ELECTRON_UA_VERSIONS.chrome);
  const electronDrift = Math.abs(actualElectron - ELECTRON_UA_VERSIONS.electron);

  if (chromeDrift >= 5 || electronDrift >= 3) {
    console.warn(
      "[QuestFlow] User-Agent version drift detected. " +
      `Expected Chrome ${ELECTRON_UA_VERSIONS.chrome}/Electron ${ELECTRON_UA_VERSIONS.electron}, ` +
      `got Chrome ${actualChrome}/Electron ${actualElectron}.`
    );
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
  if (isQuestHome()) initPanel();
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
  if (keydownHandler) {
    document.removeEventListener("keydown", keydownHandler);
    keydownHandler = null;
  }
  isInitialized = false;
}

export async function reinitialize(): Promise<void> {
  dispose();
  await init();
}
