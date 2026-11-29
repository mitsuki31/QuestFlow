import { QUEST_HOME_PATH } from "../../constants";

export function isQuestHome(): boolean {
  return window.location.pathname === QUEST_HOME_PATH;
}

export function isQuestHomeOrQuests(): boolean {
  const path = window.location.pathname;
  return path === QUEST_HOME_PATH || path === "/quests" || path.startsWith("/quests/");
}
