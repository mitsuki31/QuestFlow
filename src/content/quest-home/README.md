# Quest Home Module Refactor

This module has been refactored from a single large file (`quest-home.ts`) into multiple smaller, focused modules following the pattern established by `quest-code.ts`. The content-script entry point is `src/content/quest-home.ts`; the modules below live in `src/content/quest-home/`.

## Modules

1. **constants.ts** — `ELEMENT_IDS` and `STYLE_ID` constants
2. **dom.ts** — DOM helpers (`getQuestControls`, `getQuestButton`, `getExpandButton`, `getQuestPanel`, `getQuestListContainer`, `createElement`)
3. **styles.ts** — runtime-injected, `qf`-prefixed UI stylesheet (`STYLESHEET`, `injectStyles`, `removeStyles`)
4. **navigation.ts** — URL checks (`isQuestHome`, `isQuestHomeOrQuests`)
5. **state.ts** — in-memory quest and history state cache with subscriptions (`questState`)
6. **account.ts** — requests account identity from background (`requestQuestAccount`)
7. **button.ts** — "Run Quests" button creation and click handling (`createQuestButton`, `destroyQuestButton`, `handleButtonClick`)
8. **panel.ts** — expandable quest progress panel with tabs (`initPanel`, `togglePanel`, `setPanelExpanded`, `destroyPanel`)
9. **quest.ts** — quest list item UI (`renderQuestList`, `clearQuestList`, `badgeFor`)
10. **history.ts** — history tab renderer (`renderQuestHistory`)
11. **history-storage.ts** — per-account `localStorage` history adapter (`loadQuestHistory`, `recordQuestCompletions`)
12. **messages.ts** — postMessage bridge from quest-code (`handleQuestMessage`, `isQuestMessage`, `handleWindowMessage`)
13. **route-watcher.ts** — SPA navigation detection (`watchRouteChanges`, `stopWatchingRouteChanges`, `handleRouteChange`)
14. **lifecycle.ts** — initialization, cleanup, and re-init (`init`, `dispose`, `reinitialize`, `removeElements`)

## Design Goals Achieved

- **Separation of Concerns**: Each module has a single, well-defined responsibility
- **Maintainability**: Smaller files are easier to understand and modify
- **Reusability**: Functions can be imported and used independently where needed
- **Consistency**: Follows the same pattern as the quest-code module
- **Preserved Functionality**: All original behavior is maintained exactly