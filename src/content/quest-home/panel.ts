import { QF_AUTHORS } from "../../constants";
import { logger } from "../../utils";

import { requestQuestAccount } from "./account";
import { ELEMENT_IDS } from "./constants";
import { createElement, getExpandButton, getQuestControls, getQuestPanel } from "./dom";
import { renderQuestHistory } from "./history";
import { clearQuestList, renderQuestList } from "./quest";
import { questState } from "./state";

let unsubscribe: (() => void) | null = null;
let closeTimer: ReturnType<typeof setTimeout> | null = null;
let outsideListenersAttached = false;

type PanelTab = "active" | "history";

let selectedTab: PanelTab = "active";

function addOutsideListeners(): void {
  if (outsideListenersAttached) return;
  document.addEventListener("pointerdown", handlePointerDown);
  document.addEventListener("keydown", handleDocumentKeydown);
  outsideListenersAttached = true;
}

function removeOutsideListeners(): void {
  if (!outsideListenersAttached) return;
  document.removeEventListener("pointerdown", handlePointerDown);
  document.removeEventListener("keydown", handleDocumentKeydown);
  outsideListenersAttached = false;
}

function cancelClose(): void {
  if (!closeTimer) return;
  clearTimeout(closeTimer);
  closeTimer = null;
}

function closePanel(restoreFocus: boolean): void {
  selectedTab = "active";
  const panel = getQuestPanel();
  if (!panel) return;

  removeOutsideListeners();
  cancelClose();

  panel.classList.remove("qf-panel--open");
  panel.classList.add("qf-panel--closing");
  panel.setAttribute("aria-hidden", "true");
  closeTimer = setTimeout(() => {
    panel.remove();
    clearQuestList();
    closeTimer = null;
    if (restoreFocus) getExpandButton()?.focus();
  }, 150);
}

function createTab(
  id: string,
  label: string,
  controls: string,
  selected: boolean,
): HTMLButtonElement {
  const tab = createElement("button");
  tab.id = id;
  tab.type = "button";
  tab.className = "qf-panel-tab";
  tab.setAttribute("role", "tab");
  tab.setAttribute("aria-controls", controls);
  tab.setAttribute("aria-selected", String(selected));
  tab.tabIndex = selected ? 0 : -1;
  tab.textContent = label;
  return tab;
}

function activateTab(tab: PanelTab): void {
  selectedTab = tab;
  renderPanel();
}

function handleTabKeydown(event: KeyboardEvent): void {
  const tabList = event.currentTarget;
  if (!(tabList instanceof HTMLElement)) return;

  const tabs = Array.from(
    tabList.querySelectorAll<HTMLButtonElement>("[role='tab']"),
  );
  const currentIndex = tabs.findIndex(tab => tab === event.target);
  if (currentIndex < 0 || tabs.length === 0) return;

  let nextIndex: number;
  if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
  else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
  else if (event.key === "Home") nextIndex = 0;
  else if (event.key === "End") nextIndex = tabs.length - 1;
  else return;

  event.preventDefault();
  const nextTab = tabs[nextIndex];
  if (!nextTab) return;
  activateTab(nextTab.id === ELEMENT_IDS.historyTab ? "history" : "active");
  nextTab.focus();
}

function createPanelHeader(): HTMLElement {
  const header = createElement("header");
  header.id = ELEMENT_IDS.panelHeader;
  header.className = "qf-panel-header";

  const titleGroup = createElement("div");
  titleGroup.className = "qf-panel-header__title";
  const title = createElement("h3");
  title.id = ELEMENT_IDS.panelTitle;
  title.textContent = "Auto Quest";

  const count = createElement("span");
  count.id = ELEMENT_IDS.activeCountBadge;
  count.className = "qf-panel-header__badge";
  titleGroup.append(title, count);

  const closeButton = createElement("button");
  closeButton.id = ELEMENT_IDS.closeButton;
  closeButton.type = "button";
  closeButton.className = "qf-close-btn";
  closeButton.setAttribute("aria-label", "Close quest panel");
  closeButton.innerHTML = `<svg class="qf-close-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
  closeButton.addEventListener("click", () => setPanelExpanded(false, true));
  header.append(titleGroup, closeButton);

  return header;
}

function createPanelTabs(): HTMLElement {
  const tabs = createElement("div");
  tabs.className = "qf-panel-tabs";
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Quest panel sections");

  const activeTab = createTab(
    ELEMENT_IDS.activeTab,
    "Active quests",
    ELEMENT_IDS.questList,
    selectedTab === "active",
  );
  const historyTab = createTab(
    ELEMENT_IDS.historyTab,
    "History",
    ELEMENT_IDS.historyList,
    selectedTab === "history",
  );
  activeTab.addEventListener("click", () => activateTab("active"));
  historyTab.addEventListener("click", () => activateTab("history"));
  tabs.addEventListener("keydown", handleTabKeydown);
  tabs.append(activeTab, historyTab);

  return tabs;
}

function createPanelContent(): [HTMLDivElement, HTMLDivElement] {
  const list = createElement("div");
  list.id = ELEMENT_IDS.questList;
  list.className = "qf-quest-list";
  list.setAttribute("role", "tabpanel");
  list.setAttribute("aria-labelledby", ELEMENT_IDS.activeTab);
  list.tabIndex = 0;

  const historyList = createElement("div");
  historyList.id = ELEMENT_IDS.historyList;
  historyList.className = "qf-quest-list qf-history-list";
  historyList.setAttribute("role", "tabpanel");
  historyList.setAttribute("aria-labelledby", ELEMENT_IDS.historyTab);
  historyList.tabIndex = 0;
  historyList.hidden = selectedTab !== "history";

  return [list, historyList];
}

function createPanelFooter(): HTMLElement {
  const footer = createElement("footer");
  footer.id = ELEMENT_IDS.panelFooter;
  footer.className = "qf-panel-footer";

  const status = createElement("span");
  status.className = "qf-status-line";
  status.textContent = "Quest progress updates appear here while automation runs.";

  function setStatusTemporarily(message: string, color?: string, ms = 5000): void {
    const original = status.textContent;
    const originalColor = status.style.color;
    status.textContent = message;
    if (color) status.style.color = color;

    setTimeout(() => {
      status.textContent = original;
      status.style.color = originalColor;
    }, ms);
  }

  const statusColor = {
    success: '#16A34A',
    fail: '#DC2626'
  } as const;

  const copyLogsButton = createElement("button");
  copyLogsButton.id = ELEMENT_IDS.copyLogsButton;
  copyLogsButton.type = "button";
  copyLogsButton.className = "qf-copy-logs-btn";
  copyLogsButton.textContent = "Copy logs";
  copyLogsButton.addEventListener("click", async () => {
    const logs = logger.export("text");
    try {
      await navigator.clipboard.writeText(logs);
      setStatusTemporarily("✔ Logs copied to clipboard.", statusColor.success);
      return;
    } catch {
      // Fall through to textarea fallback.
    }

    // Create an invisible textarea as fallback method
    const textarea = document.createElement("textarea");
    textarea.value = logs;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    try {
      // `execCommand` is a deprecated method, but since using modern ClipboardAPI has failed,
      // there is no other option other than using this legacy method as fallback.
      document.execCommand("copy");
      setStatusTemporarily("✔ Logs copied to clipboard.", statusColor.success);
    } catch {
      setStatusTemporarily("✗ Failed to copy logs.", statusColor.fail);
    }
    document.body.removeChild(textarea);
  });

  const credits = createElement("div");
  credits.className = "qf-credits";
  credits.append("Inspired by ");

  const author = createElement("a");
  author.href = QF_AUTHORS[0].url;
  author.target = "_blank";
  author.rel = "noopener noreferrer";
  author.innerHTML = `<b>${QF_AUTHORS[0].name}</b>`;
  credits.append(author, " · Developed by ");

  const contributor = createElement("a");
  contributor.href = QF_AUTHORS[1].url;
  contributor.target = "_blank";
  contributor.rel = "noopener noreferrer";
  contributor.innerHTML = `<b>${QF_AUTHORS[1].name}</b>`;

  credits.appendChild(contributor);
  footer.append(status, copyLogsButton, credits);

  return footer;
}

function createPanel(): HTMLElement {
  const panel = createElement("section");
  panel.id = ELEMENT_IDS.panel;
  panel.className = "qf-panel";
  panel.setAttribute("role", "region");
  panel.setAttribute("aria-labelledby", ELEMENT_IDS.panelTitle);

  const header = createPanelHeader();
  const tabs = createPanelTabs();
  const [list, historyList] = createPanelContent();
  const footer = createPanelFooter();

  panel.append(header, tabs, list, historyList, footer);
  panel.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      setPanelExpanded(false, true);
    }
  });
  return panel;
}

function renderPanel(): void {
  const controls = getQuestControls();
  if (!controls) return;
  const { isPanelExpanded, buttonState } = questState.getState();
  let panel = getQuestPanel();

  if (isPanelExpanded) {
    addOutsideListeners();
    cancelClose();
    if (!panel) {
      panel = createPanel();
      controls.prepend(panel);
      const openedPanel = panel;
      requestAnimationFrame(() => {
        if (openedPanel.isConnected && questState.getState().isPanelExpanded) {
          openedPanel.classList.add("qf-panel--open");
        }
      });
    } else {
      panel.classList.remove("qf-panel--closing");
      panel.classList.add("qf-panel--open");
      panel.removeAttribute("aria-hidden");
    }
    const list = panel.querySelector<HTMLElement>("#" + ELEMENT_IDS.questList);
    const historyList = panel.querySelector<HTMLElement>("#" + ELEMENT_IDS.historyList);
    const activeTab = panel.querySelector<HTMLButtonElement>("#" + ELEMENT_IDS.activeTab);
    const historyTab = panel.querySelector<HTMLButtonElement>("#" + ELEMENT_IDS.historyTab);

    if (list && historyList && activeTab && historyTab) {
      const showHistory = selectedTab === "history";
      activeTab.setAttribute("aria-selected", String(!showHistory));
      historyTab.setAttribute("aria-selected", String(showHistory));
      activeTab.tabIndex = showHistory ? -1 : 0;
      historyTab.tabIndex = showHistory ? 0 : -1;
      list.hidden = showHistory;
      historyList.hidden = !showHistory;
      if (showHistory) {
        renderQuestHistory(
          historyList,
          questState.getQuestHistory(),
          questState.getState().historyStatus,
        );
      } else {
        renderQuestList(list, questState.getQuests());
      }
    }
    const count = panel.querySelector<HTMLElement>("#" + ELEMENT_IDS.activeCountBadge);
    if (count) count.textContent = `${questState.activeCount} active`;
    const status = panel.querySelector<HTMLElement>(".qf-status-line");
    if (status) {
      const { historyStatus } = questState.getState();
      status.textContent = selectedTab === "history"
        ? historyStatus === "ready"
          ? "History is stored locally for this Discord account in this browser."
          : historyStatus === "loading"
            ? "Detecting the current Discord account…"
            : "History is unavailable until Discord account detection succeeds."
        : buttonState.mode === "loading"
          ? "Starting automation…"
          : "Quest progress updates appear here while automation runs.";
    }
    return;
  }
  closePanel(false);
}

function handlePointerDown(event: PointerEvent): void {
  const controls = getQuestControls();
  if (!controls || !questState.getState().isPanelExpanded) return;
  const target = event.target;
  if (target instanceof Node && !controls.contains(target)) setPanelExpanded(false, false);
}

function handleDocumentKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape" && questState.getState().isPanelExpanded) {
    setPanelExpanded(false, true);
  }
}

export function setPanelExpanded(expanded: boolean, restoreFocus = false): void {
  if (questState.getState().isPanelExpanded === expanded) return;
  questState.setPanelExpanded(expanded);
  if (!expanded && restoreFocus) getExpandButton()?.focus();
}

export function togglePanel(): void {
  setPanelExpanded(!questState.getState().isPanelExpanded);
}

export function initPanel(forceAccountProbe = false): void {
  unsubscribe?.();
  unsubscribe = questState.subscribe(renderPanel);
  if (
    forceAccountProbe
    || questState.getState().historyStatus === "loading"
    || questState.getState().historyStatus === "unavailable"
  ) {
    requestQuestAccount();
  }
  renderPanel();
}

export function destroyPanel(): void {
  selectedTab = "active";
  cancelClose();
  unsubscribe?.();
  unsubscribe = null;
  removeOutsideListeners();
  getQuestPanel()?.remove();
  clearQuestList();
}
