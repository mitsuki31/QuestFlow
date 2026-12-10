import type { QuestHistoryEntry, QuestHistoryStatus } from "../../types";
import { badgeFor } from "./quest";

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function createMessage(titleText: string, descriptionText: string): HTMLElement {
  const message = document.createElement("div");
  message.className = "qf-empty-state qf-history-empty";

  const title = document.createElement("strong");
  title.textContent = titleText;

  const description = document.createElement("p");
  description.textContent = descriptionText;

  message.append(title, description);
  return message;
}

function renderEmptyState(
  container: HTMLElement,
  status: QuestHistoryStatus,
): void {
  if (status === "loading") {
    container.replaceChildren(createMessage(
      "Detecting your Discord account…",
      "History will appear once QuestFlow identifies the active account.",
    ));
    return;
  }

  if (status === "unavailable") {
    container.replaceChildren(createMessage(
      "History unavailable",
      "QuestFlow could not identify the current Discord account. Active quests still work, but new history will not be recorded.",
    ));
    return;
  }

  container.replaceChildren(createMessage(
    "No quest history yet",
    "Quests completed by QuestFlow will appear here with their completion time.",
  ));
}

export function renderQuestHistory(
  container: HTMLElement,
  entries: readonly QuestHistoryEntry[],
  status: QuestHistoryStatus,
): void {
  if (status !== "ready" || entries.length === 0) {
    renderEmptyState(container, status);
    return;
  }

  const items: HTMLElement[] = [];

  for (const entry of entries) {
    const completedAt = new Date(entry.completedAt);
    if (Number.isNaN(completedAt.getTime())) continue;

    const item = document.createElement("article");
    item.className = "qf-history-item";
    item.dataset.questId = entry.id;

    const header = document.createElement("div");
    header.className = "qf-history-header";

    const badgeData = badgeFor(entry.taskType);
    const badge = document.createElement("span");
    badge.className = `qf-quest-badge qf-quest-badge--${badgeData.type}`;
    badge.textContent = badgeData.label;

    const name = document.createElement("div");
    name.className = "qf-history-name";
    name.textContent = entry.name;
    name.title = entry.name;

    header.append(badge, name);

    const time = document.createElement("time");
    time.className = "qf-history-time";
    time.dateTime = completedAt.toISOString();
    time.textContent = dateFormatter.format(completedAt);
    time.title = completedAt.toLocaleString();

    item.append(header, time);
    items.push(item);
  }

  if (items.length === 0) {
    renderEmptyState(container, status);
    return;
  }

  container.replaceChildren(...items);
}
