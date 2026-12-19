import { QUEST_HISTORY_MAX_DATE_MS, QUEST_HISTORY_MAX_ENTRIES, QUEST_HISTORY_STORAGE_KEY } from "../../constants";
import { isDiscordSnowflake } from "../../shared/account";
import type { DiscordSnowflake, QuestHistoryEntry, QuestListItem } from "../../types";
import { logger } from "../../utils";

let hasWarnedAboutStorage = false;

export interface RawHistoryStore {
  version?: unknown;
  accounts?: unknown;
}

export interface HistoryStore extends Required<RawHistoryStore> {
  version: 1;
  accounts: {
    [snowflake: DiscordSnowflake]: QuestHistoryEntry[];
  };
}

function createEmptyStore(): HistoryStore {
  return { version: 1, accounts: {} };
}

function warnAboutStorage(error: unknown): void {
  if (hasWarnedAboutStorage) return;
  hasWarnedAboutStorage = true;
  logger.warn(
    "Quest history storage is unavailable or unreadable; " +
    "using in-memory history for this page.",
    error,
  );
}

function isHistoryEntry(value: unknown): value is QuestHistoryEntry {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Partial<QuestHistoryEntry>;
  return (
    typeof entry.id === "string"
      && entry.id.length > 0
      && typeof entry.name === "string"
      && entry.name.length > 0
      && (typeof entry.taskType === "undefined" || typeof entry.taskType === "string")
      && typeof entry.completedAt === "number"
      && Number.isFinite(entry.completedAt)
      && entry.completedAt > 0
      && entry.completedAt <= QUEST_HISTORY_MAX_DATE_MS
  );
}

function sanitizeEntries(value: unknown): QuestHistoryEntry[] {
  if (!Array.isArray(value)) return [];

  const entries: QuestHistoryEntry[] = [];
  const ids = new Set<string>();

  for (const candidate of value) {
    if (!isHistoryEntry(candidate) || ids.has(candidate.id)) continue;
    ids.add(candidate.id);
    entries.push({
      id: candidate.id,
      name: candidate.name,
      completedAt: candidate.completedAt,
      ...(
        typeof candidate.taskType !== 'undefined'
          ? { taskType: candidate.taskType }
          : {}
      ),
    });
    if (entries.length >= QUEST_HISTORY_MAX_ENTRIES) break;
  }

  return entries;
}

function readHistoryStore(): HistoryStore {
  try {
    const raw = window.localStorage.getItem(QUEST_HISTORY_STORAGE_KEY);
    if (raw === null) return createEmptyStore();

    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return createEmptyStore();

    const candidate = parsed as { version?: unknown; accounts?: unknown; };
    if (candidate.version !== 1) return createEmptyStore();
    if (
      typeof candidate.accounts !== "object"
        || candidate.accounts === null
        || Array.isArray(candidate.accounts)
    ) return createEmptyStore();

    const store = createEmptyStore();
    for (const [accountId, entries] of Object.entries(candidate.accounts)) {
      if (!isDiscordSnowflake(accountId)) continue;
      const sanitized = sanitizeEntries(entries);
      if (sanitized.length > 0) store.accounts[accountId] = sanitized;
    }
    return store;
  } catch (error) {
    warnAboutStorage(error);
    return createEmptyStore();
  }
}

function writeHistoryStore(store: HistoryStore): void {
  try {
    window.localStorage.setItem(
      QUEST_HISTORY_STORAGE_KEY,
      JSON.stringify(store),
    );
  } catch (error) {
    warnAboutStorage(error);
  }
}

function mergeHistory(
  ...groups: readonly (readonly QuestHistoryEntry[])[]
): QuestHistoryEntry[] {
  const byId = new Map<string, QuestHistoryEntry>();
  for (const group of groups) {
    for (const entry of group) {
      const existing = byId.get(entry.id);
      if (!existing || entry.completedAt < existing.completedAt) {
        byId.set(entry.id, entry);
      }
    }
  }

  return [...byId.values()]
    .sort((a, b) => b.completedAt - a.completedAt)
    .slice(0, QUEST_HISTORY_MAX_ENTRIES);
}

export function loadQuestHistory(accountId: string): QuestHistoryEntry[] {
  if (!isDiscordSnowflake(accountId)) return [];
  return readHistoryStore().accounts[accountId] ?? [];
}

export function recordQuestCompletions(
  accountId: string,
  history: readonly QuestHistoryEntry[],
  quests: readonly QuestListItem[],
): QuestHistoryEntry[] {
  if (!isDiscordSnowflake(accountId)) return [...history];

  const ids = new Set(history.map(entry => entry.id));
  const candidates: QuestListItem[] = [];

  for (const quest of quests) {
    if (
      typeof quest !== "object"
        || quest === null
        || quest.completed !== true
        || typeof quest.id !== "string"
        || quest.id.length === 0
        || typeof quest.name !== "string"
        || quest.name.length === 0
        || ids.has(quest.id)
    ) continue;

    ids.add(quest.id);
    candidates.push(quest);
  }

  if (candidates.length === 0) return [...history];

  // Read before assigning timestamps so another tab's earlier completion wins.
  const store = readHistoryStore();
  const storedHistory = store.accounts[accountId] ?? [];
  const storedIds = new Set(storedHistory.map(entry => entry.id));
  const completedAt = Date.now();
  const additions = candidates
    .filter(quest => !storedIds.has(quest.id))
    .map(quest => ({
      id: quest.id,
      name: quest.name,
      completedAt,
      ...(
        typeof quest.taskType !== "undefined"
          ? { taskType: quest.taskType }
          : {}
      ),
    }));

  const nextHistory = mergeHistory(storedHistory, history, additions);

  if (additions.length > 0) {
    store.accounts[accountId] = nextHistory;
    writeHistoryStore(store);
  }

  return nextHistory;
}
