import { isDiscordSnowflake } from "../../shared/account";
import type {
  ButtonState,
  QuestHistoryEntry,
  QuestHistoryStatus,
  QuestListItem,
} from "../../types";
import { loadQuestHistory, recordQuestCompletions } from "./history-storage";

interface QuestStateData {
  quests: Map<string, QuestListItem>;
  history: QuestHistoryEntry[];
  accountId: string | null;
  historyStatus: QuestHistoryStatus;
  isPanelExpanded: boolean;
  buttonState: ButtonState;
}

type Subscriber = () => void;

class QuestState {
  private data: QuestStateData = {
    quests: new Map(),
    history: [],
    accountId: null,
    historyStatus: "loading",
    isPanelExpanded: false,
    buttonState: { mode: "idle", message: "" },
  };

  private subscribers = new Set<Subscriber>();

  subscribe(callback: Subscriber): () => void {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  }

  getState(): Readonly<QuestStateData> {
    return this.data;
  }

  getQuests(): QuestListItem[] {
    return Array.from(this.data.quests.values());
  }

  getQuestHistory(): readonly QuestHistoryEntry[] {
    return this.data.history;
  }

  setQuestAccount(accountId: string): void {
    if (!isDiscordSnowflake(accountId)) {
      this.setQuestHistoryUnavailable();
      return;
    }

    if (this.data.accountId === accountId) {
      if (this.data.historyStatus !== "ready") {
        this.data.history = loadQuestHistory(accountId);
        this.data.historyStatus = "ready";
        this.notify();
      }
      return;
    }

    this.data.accountId = accountId;
    this.data.history = loadQuestHistory(accountId);
    this.data.historyStatus = "ready";
    this.data.quests = new Map();
    this.notify();
  }

  setQuestHistoryUnavailable(): void {
    if (this.data.accountId !== null) return;
    if (this.data.historyStatus === "unavailable") return;
    this.data.historyStatus = "unavailable";
    this.notify();
  }

  replaceQuests(
    quests: QuestListItem[],
    accountId?: string | undefined,
  ): void {
    this.selectAccount(accountId);
    this.recordCompletions(quests, accountId);
    this.data.quests = new Map(quests.map(quest => [quest.id, quest]));
    this.notify();
  }

  upsertQuest(
    quest: QuestListItem,
    accountId?: string | undefined,
  ): void {
    this.selectAccount(accountId);
    this.recordCompletions([quest], accountId);
    this.data.quests.set(quest.id, quest);
    this.notify();
  }

  setPanelExpanded(expanded: boolean): void {
    if (this.data.isPanelExpanded === expanded) return;
    this.data.isPanelExpanded = expanded;
    this.notify();
  }

  setButtonState(mode: ButtonState["mode"], message = ""): void {
    if (
      this.data.buttonState.mode === mode
      && this.data.buttonState.message === message
    ) return;

    this.data.buttonState = { mode, message };
    this.notify();
  }

  get activeCount(): number {
    return this.data.quests.size;
  }

  private selectAccount(accountId: string | undefined): void {
    if (!accountId || this.data.accountId === accountId) return;

    this.data.accountId = accountId;
    this.data.history = loadQuestHistory(accountId);
    this.data.historyStatus = "ready";
    this.data.quests = new Map();
  }

  private recordCompletions(
    quests: readonly QuestListItem[],
    accountId: string | undefined,
  ): void {
    if (
      !accountId
      || this.data.accountId !== accountId
      || this.data.historyStatus !== "ready"
    ) return;

    this.data.history = recordQuestCompletions(
      accountId,
      this.data.history,
      quests,
    );
  }

  private notify(): void {
    for (const callback of this.subscribers) {
      callback();
    }
  }
}

export const questState = new QuestState();
