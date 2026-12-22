export const GH_REPO_URL = "https://github.com/mitsuki31/QuestFlow";

export const QF_AUTHORS = [
  // 0 => Original author
  {
    name: "nvckai",
    url: "https://github.com/nvckai/"
  },
  // 1 => Successor
  {
    name: "mitsuki31",
    url: "https://github.com/mitsuki31/"
  }
] as const;

/** Discord target domains */
export const DISCORD_DOMAINS = [
  "discord.com",
  "canary.discord.com",
  "ptb.discord.com"
] as const;

/** Electron User-Agent */
export const ELECTRON_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/1.0.9259 Chrome/148.0.7778.280 Electron/42.11.4 Safari/537.36';

export const ELECTRON_UA_VERSIONS = (() => {
  const chromeMatch = ELECTRON_USER_AGENT.match(/Chrome\/(\d+)/);
  const electronMatch = ELECTRON_USER_AGENT.match(/Electron\/(\d+)/);
  return {
    chrome: chromeMatch?.[1] ? parseInt(chromeMatch[1], 10) : 0,
    electron: electronMatch?.[1] ? parseInt(electronMatch[1], 10) : 0,
  };
})();

export const QUEST_MAX_CONCURRENCY = 3;  // Preventing from rate limit errors
// Stagger between quest enqueues so first POSTs don't fire in lockstep (§6.1).
export const QUEST_REQUEST_STAGGER_MS = 500;
// Bounds the Discord webpack-runtime wait (waitForWebpack): poll interval in ms.
export const QUEST_CHECK_INTERVAL = 100;
// Bounds the Discord webpack-runtime wait (waitForWebpack): max attempts x QUEST_CHECK_INTERVAL ms (~10 s).
export const QUEST_MAX_ATTEMPTS = 100;
export const QUEST_RETRY_MAX_ATTEMPTS = 15;
export const QUEST_RETRY_BASE_DELAY = 2_000;
export const QUEST_RETRY_MAX_DELAY = 30_000;
export const QUEST_HEARTBEAT_INTERVAL = 25_000;
export const QUEST_HEARTBEAT_JITTER = 5_000;
export const QUEST_HEARTBEAT_MIN_SPACING = 2_000;
export const QUEST_STALL_NO_PROGRESS_MS = 90_000;  // Orion-pattern abort window (§7.4)
export const QUEST_MAX_STALL_CHECKS = 10;          // consecutive no-progress steps before stall
export const QUEST_VIDEO_INTERVAL_MIN = 7_000;
export const QUEST_VIDEO_INTERVAL_JITTER = 2_500;  // → 7–9.5 s, matching Orion rnd(7000,9500)
// Endpoint URLs
export const QUEST_VPROGRESS_URL = "/quests/{ID}/video-progress";  // replace the {ID}
export const QUEST_HEARTBEAT_URL = "/quests/{ID}/heartbeat";       // replace the {ID}

export const QUEST_HOME_PATH = "/quest-home";
export const QUEST_ICON_URL = "https://cdn.prod.website-files.com/6257adef93867e50d84d30e2/66e3d8014ea898f3a4b2156c_Symbol.svg";

export const EXPAND_ICON_URL = "https://pic.onlinewebfonts.com/thumbnails/icons_378683.svg";

export const SUPPORTED_TASKS = [
  "WATCH_VIDEO",
  "PLAY_ON_DESKTOP",
  "STREAM_ON_DESKTOP",
  "PLAY_ACTIVITY",
  "WATCH_VIDEO_ON_MOBILE"
] as const;


// ========== Quest History ==========

export const QUEST_HISTORY_STORAGE_KEY = "questflow.questHistory";
export const QUEST_HISTORY_MAX_ENTRIES = 200;
export const QUEST_HISTORY_MAX_DATE_MS = 8.64e15;
