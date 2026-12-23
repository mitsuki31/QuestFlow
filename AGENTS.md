# AGENTS.md

This file provides guidance for AI agents working with the QuestFlow codebase.

## Project Overview

**QuestFlow** — Manifest V3 browser extension (Chromium/Firefox) that automates Discord quest completion. Injects code into Discord's web client, hooks internal webpack modules, spoofs User-Agent to mimic Discord desktop client, processes quests concurrently.

**Key capabilities:**
- Video watching quests (`WATCH_VIDEO`, `WATCH_VIDEO_ON_MOBILE`)
- Desktop game playing (`PLAY_ON_DESKTOP`)
- Desktop streaming (`STREAM_ON_DESKTOP`)
- Activity playing (`PLAY_ACTIVITY`)

## Architecture

### Source Structure

```
src/
├── background/           # Service worker (background.js)
│   └── index.ts          # Message handling, quest-code injection via chrome.scripting
├── content/
│   ├── quest-home/       # UI on quest-home page (quest-home.js)
│   │   ├── button.ts     # "Run Quests" button creation & click handling
│   │   ├── panel.ts      # Expandable quest progress panel & tabs
│   │   ├── lifecycle.ts  # Initialization, cleanup, route watching
│   │   ├── route-watcher.ts  # SPA navigation detection
│   │   ├── messages.ts   # postMessage bridge from quest-code
│   │   ├── account.ts    # Requests account identity from background
│   │   ├── history-storage.ts # Per-account localStorage history adapter
│   │   ├── history.ts    # Quest history tab renderer
│   │   ├── quest.ts      # Quest list item UI updates
│   │   ├── state.ts      # In-memory quest and history state cache
│   │   ├── dom.ts        # DOM helpers
│   │   ├── constants.ts  # Element and stylesheet IDs
│   │   ├── styles.ts     # Runtime-injected, prefixed UI stylesheet
│   │   └── navigation.ts # URL checks
│   ├── quest-code/       # Injected into MAIN world (quest-code.js)
│   │   ├── runner.ts     # Entry point, parallel quest orchestration
│   │   ├── processor.ts  # Video/heartbeat API calls, progress tracking
│   │   └── state.ts      # Quest filtering, channel resolution, state init
│   ├── quest-home.ts     # Content script entry point (quest-home.js)
│   ├── quest-code.ts     # Content script entry point (quest-code.js)
│   └── account-code.ts   # MAIN-world account identity probe (account-code.js)
├── discord/
│   ├── modules.ts        # Webpack module finder (findModule)
│   ├── current-user.ts   # Current Discord account ID lookup
│   └── webpack.ts        # Extracts webpackRequire from Discord
├── shared/
│   ├── account.ts        # Discord snowflake validator
│   ├── logging.ts        # flushLogs(): drains logger buffer into QUEST_LOG messages
│   └── messaging.ts      # postMessage bridge quest-code ↔ quest-home
├── userscript/           # Runs at document_start in MAIN world
│   └── user-agent-override.ts  # Overrides navigator.userAgent/platform
├── utils/
│   ├── index.ts          # Barrel: sleep(), withRetry(), isDiscordPageUrl(); re-exports quest/logger/queue
│   ├── logger.ts         # QuestLogger class + shared `logger` instance (in-memory, exportable)
│   ├── manifest.ts       # Extension manifest getters (getManifest/getName/getVersion)
│   ├── project-config.ts # PROJECT.ini parser used by build scripts
│   ├── project-config.d.ts # ProjectConfig section types
│   ├── queue.ts          # TaskQueue: FIFO concurrency-limited task queue (realm-agnostic)
│   └── quest.ts          # questUrl() endpoint builder
├── constants.ts          # Shared constants (User-Agent, endpoints, SUPPORTED_TASKS, history keys)
└── types.ts              # All TypeScript interfaces
```

### Test Structure

`tests/` mirrors `src/` for browser-free unit tests: `tests/background/`, `tests/discord/`, `tests/quest-code/`, `tests/quest-home/`, `tests/scripts/`, `tests/shared/`, and `tests/utils/`, plus `tests/helpers/fakes.ts` and `tests/helpers/types.ts` (hand-rolled typed fakes). `tsconfig.test.json` extends `tsconfig.json` and is the only config with the `#/*` → `src/*` path alias; `tests/**/*.ts` is not included in the root `tsconfig.json`.

### Build Outputs (`dist/`)

When building with `--all` flag (default for `npm run build` and `npm run build:prod`):

| File | Format | Purpose |
|------|--------|---------|
| `chrome/background.js` | ESM | Service worker (Chrome) |
| `chrome/quest-home.js` | IIFE | Content script on quest pages |
| `chrome/quest-code.js` | IIFE | Injected into MAIN world via `chrome.scripting` |
| `chrome/account-code.js` | IIFE | Account identity probe injected into MAIN world |
| `chrome/user-agent-override.js` | IIFE | Runs at `document_start` in MAIN world |
| `chrome/manifest.json` | JSON | Chrome Manifest V3 |
| `chrome/rules.json` | JSON | Declarative Net Request rules |
| `firefox/background.js` | ESM | Background script (Firefox `background.scripts`) |
| `firefox/quest-home.js` | IIFE | Content script on quest pages |
| `firefox/quest-code.js` | IIFE | Injected into MAIN world via `chrome.scripting` |
| `firefox/account-code.js` | IIFE | Account identity probe injected into MAIN world |
| `firefox/user-agent-override.js` | IIFE | Runs at `document_start` in MAIN world |
| `firefox/manifest.json` | JSON | Firefox Manifest V3 |
| `firefox/rules.json` | JSON | Declarative Net Request rules |

Each browser directory also receives `assets/` (icons) copied verbatim. `scripts/build.ts` copies `public/` except `manifest.json`, then calls `generateManifest()` for that browser; do not hand-edit `dist/**/manifest.json`.

Single-browser builds output directly to `dist/` (default: Chrome).

### Data Flow

1. **`quest-home.js` loads on every Discord page** (`https://discord.com/*` and `https://canary.discord.com/*`, `document_idle`); the button/panel is created only on `/quest-home`, `/quests`, and `/quests/*` (`isQuestHomeOrQuests()`)
2. **User clicks "Run Quests"** → `background.js` receives `executeQuestCode` message
3. **Background sets `window.__QUEST_VERSION`**, then injects `quest-code.js` into the tab's MAIN world via `chrome.scripting.executeScript`
4. **`quest-code.js` waits for Discord's webpack runtime**, extracts `webpackRequire`
5. **Finds Discord internal modules** (`QuestsStore`, `ChannelStore`, `GuildChannelStore`, API module, `UserStore`)
6. **Filters active, uncompleted, supported quests** → initializes `QuestStateI[]`
7. **Runs quests through a `TaskQueue` capped at `QUEST_MAX_CONCURRENCY` (3)**, starting each quest `QUEST_REQUEST_STAGGER_MS` apart → each quest loops calling the API until complete or stalled; `window.__QUEST_RUNNING` prevents overlapping runs
8. **Progress updates (including task type) sent via `window.postMessage`**; the logger is drained with `flushLogs()` into `QUEST_LOG` messages. `quest-home.js` validates incoming messages, updates the UI panel, and appends log entries to its logger (`Copy logs` exports them)
9. **Account probe**: `resolveQuestAccount` injects `account-code.js`, which posts `QUEST_ACCOUNT`; `quest-home.js` uses the snowflake to load/save per-account history in `localStorage` (`questflow.questHistory`, max 200 entries)

## Dev Environment

Node 26 is pinned by `.nvmrc` (`v26.13`); CI builds on Node 24 and runs `npm ci`. `scripts/build-manifest.ts` uses `import.meta.main`, which requires Node ≥24.2, so the README's older "Node 20+" note is not sufficient. No linter/formatter is configured; `npm run typecheck` checks both `tsconfig.json` and `tsconfig.test.json`, and `npm test` runs the browser-free test suite.

## Development Commands

```bash
# Type checking
npm run typecheck           # One-off (app tsconfig.json + tests tsconfig.test.json)
npm run typecheck:watch     # Watch mode (tsconfig.json only)

# Tests
npm test                    # Browser-free unit tests (node:test via tsx)

# Development builds (sourcemaps, no minify)
npm run build               # Build ALL browsers (--all) → dist/chrome/ + dist/firefox/
npm run build:watch         # Watch mode rebuild (ALL browsers via --all)
npm run build:chrome        # Build Chrome only + manifest
npm run build:firefox       # Build Firefox only + manifest

# Production builds (minified, no sourcemaps)
npm run build:prod          # Build ALL browsers (--all) → dist/chrome/ + dist/firefox/
npm run build:chrome:prod   # Build Chrome production only
npm run build:firefox:prod  # Build Firefox production only

# Manifest generation (builds already do this; standalone use needs --output for dual builds)
npm run build:manifest -- --use chrome [--minify] [--output <dir>]
npm run build:manifest -- --use firefox [--minify] [--output <dir>]

# Packaging (creates ZIP in dist/)
npm run package             # Package dist/ as-is; no browser suffix (use after a single-browser build)
npm run package:flat        # Same, flat layout (contents at ZIP root)
npm run package:chrome      # Package dist/chrome/ (non-flat, -chrome suffix)
npm run package:firefox     # Package dist/firefox/ (auto-flat, -firefox suffix)
```

Every bundling build script (`build`, `build:watch`, `build:chrome`, `build:firefox`, and their `:prod` variants) runs `run-p clean typecheck` first: `clean` deletes `dist/` with `rimraf -I`, and type errors abort the build. `build:manifest` does not run clean/typecheck. Do not expect previous artifacts to survive.

`build:manifest` defaults `--output` to `dist/`, so after an `--all` build pass `--output dist/chrome` or `--output dist/firefox` to regenerate the right manifest.

**Production workflow:**
```bash
# Chromium (Chrome, Edge, Brave, etc.) — unflattened ZIP for folder import
npm run build:chrome:prod && npm run package:chrome

# Firefox (Zen Browser, etc.) — flat ZIP for direct .zip install
npm run build:firefox:prod && npm run package:firefox

# Both browsers (CI workflow)
npm run build:prod && npm run package:chrome && npm run package:firefox
```

ZIPs land in `dist/` as `QuestFlow-v<PROJECT.ini version>-chrome.zip` / `-firefox.zip`.

## Testing & Debugging

Browser-free unit tests live in `tests/` (mirrors `src/`), run with `npm test` (`tsx --tsconfig tsconfig.test.json --test tests/**/*.test.ts`, built-in `node:test` via tsx). Tests typecheck under `tsconfig.test.json` (extends `tsconfig.json`, strict settings) with the `#/*` alias mapped to `src/*`; hand-rolled typed fakes live in `tests/helpers/fakes.ts`. No jsdom/vitest/live-Discord tests.

DO NOT debug against discord.com as an AI agent — automated actions may suspend the account.

**Verify:** `npm run typecheck && npm run build && npm test` all green.

## Key Technical Details

### Webpack Module Extraction (`src/discord/webpack.ts`)
`webpackChunkdiscord_app.push([[Symbol()], {}, require => require])` → obtain `webpackRequire` → `.pop()` → require `webpackRequire.c` to contain >10 modules. `waitForWebpack()` retries every `QUEST_CHECK_INTERVAL` (100ms) up to `QUEST_MAX_ATTEMPTS` (100); it temporarily deletes `window.$` and restores it.

### Module Finding (`src/discord/modules.ts`)
`findModule()` iterates `webpackRequire.c`, reads every own export key (Discord's export suffixes vary), then tries the module root, applying a type-guard filter. Throwing getters/filters are caught and warned once per message. `findModule()` logs the winning module ID and export key when a type-guard matches (once per successful export), so a Discord update produces an actionable log line. `loadStores()` (in `processor.ts`) probes prototype methods such as `getQuest`, `getAllThreadsForParent`, and `getSFWDefaultChannel`; for the API module it tries the `Bo.get`/`tn.get` fast path first, then falls back to shape-based discovery via `isApiModule()` (an export exposing `get`/`post`/`del` functions). It returns `null` unless `questsStore` and `apiModule` are both found.

### Quest Processing (`src/content/quest-code/`)
- **Routing**: `runner.ts` treats `WATCH_VIDEO*` as video; every other supported type uses heartbeat.
- **Video**: POST `/quests/{id}/video-progress` with `{ timestamp }`; each step advances by the real elapsed seconds since the last POST (±1s jitter, clamped at 0), paced 7–9.5s apart via `QUEST_VIDEO_INTERVAL_MIN` + `QUEST_VIDEO_INTERVAL_JITTER`. When complete, a final POST sets `timestamp` to `secondsNeeded` if the last step fell short.
- **Heartbeat** (play/stream/activity): POST `/quests/{id}/heartbeat` with `stream_key` (or `application_id` for `PLAY_ON_DESKTOP`), then read server progress; ~25s plus up to 5s jitter, serialized per quest key with ≥2s spacing (`scheduleHeartbeatRequest`, `QUEST_HEARTBEAT_MIN_SPACING`), plus a terminal heartbeat after completion. Each scheduled request races a timeout; when it wins, the hung `api.post` is abandoned and a warning naming the quest key is logged.
- **Retry**: up to `QUEST_RETRY_MAX_ATTEMPTS` (15) consecutive failures, exponential backoff from `QUEST_RETRY_BASE_DELAY` (2s) to `QUEST_RETRY_MAX_DELAY` (30s) plus jitter; the counter resets after a successful step; 400/401/403/404/409/410 are non-retryable; 429 honors `retry_after` with a 2s floor.
- **Parallel**: `runner.ts` enqueues all `toRun` quests into `TaskQueue` (`src/utils/queue.ts`) with concurrency `QUEST_MAX_CONCURRENCY` (3), awaits `queue.awaitDrain()`, then logs the collected results. Do not replace this with unconstrained `Promise.all` (rate-limit risk).
- **Staggered starts**: queued quests begin `QUEST_REQUEST_STAGGER_MS` (500 ms) apart instead of simultaneously, and each logs a start line.
- **Stall detection**: the runner tracks each quest's last progress; a quest making no progress for `QUEST_MAX_STALL_CHECKS` (10) consecutive steps or `QUEST_STALL_NO_PROGRESS_MS` (90 s) is aborted with a `stalled` outcome (a warn log carries the last progress and last response body).
- **Failure typing & diagnostics**: every failed `StepResult` carries a required `error: Error`, and each quest request is logged at debug level (method, URL, status, latency).
- **Progress target**: `QuestStateI.secondsNeeded` comes from `taskData.target` and is both the processor's completion target and the panel's progress denominator. It is not a reliable video-runtime or completion-time estimate; do not change it merely to alter presentation.

### Account ID Lookup (`src/discord/current-user.ts`)
`getCurrentAccountId()` tries `webpackRequire("287809")` first (UserStore fast path; BetterDiscord uses the same first module ID), then falls back to a `findModule()` cache scan for exports with `getCurrentUser()`/`getUser()`, returning the store plus which path matched. `waitForCurrentAccountId()` retries up to `ACCOUNT_ID_MAX_ATTEMPTS` (10) times spaced `ACCOUNT_ID_RETRY_DELAY_MS` (3 s) apart (~30 s window), treating a throwing `getCurrentUser()` as "not ready" and continuing to poll (the throw is logged once). On success it logs the matching lookup path at debug level. `account-code.js` runs this probe in the MAIN world and emits `QUEST_ACCOUNT` (`accountId: null` on failure).

### Background Message Handler (`src/background/index.ts`)
`chrome.runtime.onMessage` is a `switch` allowlist: `getVersion`, `resolveQuestAccount`, and `executeQuestCode`, plus a `default` that responds `{ success: false, error: "Unknown action" }` and returns `false`. Both quest actions validate the sender is a Discord tab (rejecting non-Discord URLs and senders without `sender.tab`). A JSDoc block documents that `sendResponse` is called exactly once per message.

### Cross-world Messaging (`src/shared/messaging.ts`)
`window.postMessage` envelope: `{ prefix: "DISCORD_QUEST_COMPLETER", type: "QUEST_LIST" | "QUEST_UPDATE" | "QUEST_ACCOUNT" | "QUEST_LOG", data, accountId? }`. `quest-home` ignores anything failing `event.source === window` or `isQuestMessage()`; keep validators in sync with `QuestMessage` types. `sendUpdate()` attaches `accountId` when known. `src/shared/logging.ts` provides `flushLogs(logger)`, which drains the logger buffer and sends it as `QUEST_LOG`; the receiver appends at most 200 entries per message.

### User-Agent Spoofing (`src/userscript/user-agent-override.ts`)
Runs at `document_start` in MAIN world. `Object.defineProperty` overrides `navigator.userAgent` and `navigator.platform` (`Win32`) with a full Electron-like UA string.

Current UA: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/1.0.9259 Chrome/148.0.7778.280 Electron/42.11.4 Safari/537.36`

Update locations (keep in sync):
- `src/constants.ts` → `ELECTRON_USER_AGENT` (also derives `ELECTRON_UA_VERSIONS`)
- `public/rules.json` → DNR `User-Agent` header value (plain JSON, cannot import constants)

`src/content/quest-home/lifecycle.ts` warns if the real browser Chrome major is ≥5 versions newer than the spoofed Chrome. Update both values when bumping.

### About Merged Manifest V3

Since the source manifest is merged JSONC, each build differs:

| Field | Chrome | Firefox |
|-------|--------|---------|
| `$schema` | Dropped | Dropped |
| `background` | `service_worker` | `scripts` array |
| `browser_specific_settings` | Dropped | Kept (`questflow@ryumii.dev`, `strict_min_version` 142.0, `data_collection_permissions.required: ["none"]`) |

`scripts/build-manifest.ts` strips comments with its own parser (so `//` and `/* */` outside strings are allowed), drops browser-incompatible fields, and replaces placeholders. It exports `generateManifest()` for `build.ts`; CLI flags are `-u/--use`, `-m/--minify`, `-o/--output`.

Manifest facts: permissions are `declarativeNetRequestWithHostAccess`, `scripting`, `activeTab`; host permission is `https://*.discord.com/*`; content scripts match `discord.com` and `canary.discord.com`; the UA override runs at `document_start` in MAIN world, the quest UI at `document_idle`.

**Currently supported placeholders (from PROJECT.ini):**

| Name | Replace Value |
|------|---------------|
| `{name}` | `Project.name` from PROJECT.ini |
| `{version}` | `Project.version` from PROJECT.ini |
| `{description}` | `Project.description` from PROJECT.ini |
| `{homepage_url}` | `Project.url` from PROJECT.ini |

## Important Files

| File | Purpose |
|------|---------|
| `scripts/build.ts` | ESBuild config, 5 entry points, `--all` flag, copies `assets/` + `public/`, generates manifests |
| `scripts/build-manifest.ts` | JSONC manifest parser, placeholder replacement from PROJECT.ini, browser-specific field removal; exports `generateManifest()` |
| `scripts/create-zip.ts` | ZIP creation into `dist/` (dist + LICENSE + PRIVACY.md + NOTICE.md); `--browser`, `--flat` |
| `public/manifest.json` | JSONC source manifest with placeholders and both browser fields; never shipped as-is |
| `PROJECT.ini` | Single source of truth for build metadata (name, version, description, author, license, repository) |
| `tsconfig.json` | App/scripts typecheck config; excludes `tests/` |
| `tsconfig.test.json` | Test typecheck config; extends `tsconfig.json`, maps `#/*` → `src/*` |
| `tests/` | Browser-free `node:test` suite mirroring `src/`; typed fakes in `tests/helpers/` |
| `src/constants.ts` | Central constants (User-Agent, endpoints, retry/heartbeat/video timings, stall detection, stagger, concurrency cap, `SUPPORTED_TASKS`, history keys) |
| `src/utils/project-config.ts` | Validates and loads `PROJECT.ini` for both build scripts |
| `src/types.ts` | All TypeScript interfaces (Discord internals, messages, state) |
| `docs/workflow.svg` | Workflow visualization SVG for end-users. |

## Common Development Tasks

### Add New Quest Type
1. Add the task string to `SUPPORTED_TASKS` in `src/constants.ts`. Order matters: `initializeQuestState()` picks the first supported task in this array.
2. Add routing/processing in `src/content/quest-code/`: `runner.ts` selects video vs heartbeat; `processor.ts` builds the request body.
3. Ensure `initializeQuestState()` (`src/content/quest-code/state.ts`) can resolve the task config, target, and (for `PLAY_ON_DESKTOP`) application ID.
4. Update `QuestI`/`QuestTaskConfigEntry` in `src/types.ts` if the shape differs.
5. Run `npm run typecheck && npm run build && npm test`.

### Modify UI
- Button/panel: `src/content/quest-home/button.ts`, `panel.ts`
- Styles: `src/content/quest-home/styles.ts` (single runtime-injected stylesheet); keep `qf-` prefixes and IDs centralized in `constants.ts`
- Panel footer includes a "Copy logs" button (`copyLogsButton` element ID, `.qf-copy-logs-btn` style) that copies logger output to the clipboard.
- Quest list rendering: `src/content/quest-home/quest.ts`; history: `history.ts`
- Route gating and `Alt+Q` shortcut: `navigation.ts`, `lifecycle.ts`
- The panel is non-modal: keep the two native sibling buttons (Run Quests and expand) independent, preserve Escape/outside-pointer cleanup, and do not add a focus trap.

### Update Version
1. Edit `PROJECT.ini` `[Project] Version`.
2. Run `npm run build:prod` (build and manifest both read PROJECT.ini); ZIPs are named `QuestFlow-v<version>-<browser>.zip`.
3. Do not edit `package.json` version; it stays `0.0.0`.

## Conventions

- Conventional Commits with lowercase scopes: `feat(quest-home): ...`, `fix(discord): ...`, `chore(dev): ...`.
- 2-space indentation for `.ts`/`.js`/`.json`/`.md`; LF line endings; final newline for those types (`.editorconfig`).
- Relative imports only in `src/`/`scripts/` (no path aliases); tests use the `#/*` alias mapped to `src/*` in `tsconfig.test.json`. Shared helpers go through `src/utils/index.ts`.
- `verbatimModuleSyntax` and `isolatedModules` are on: use `import type` for type-only imports.
- `src/utils/logger.ts` provides `QuestLogger`/`logger` (`debug`, `info`, `warn`, `error`, `drainEntries`, `appendEntries`, `export("json" | "text")`) for in-memory, exportable logs; console output is prefixed with `[QuestFlow]`, stored entries are not.
- No ESLint/Prettier/Biome config; match the surrounding style and run `npm run typecheck`.

## Security & Code Review Guidelines

Use this section as a general methodology for auditing new changes and existing code for security vulnerabilities and logic defects.

### 1. Threat Model & Trust Boundaries
QuestFlow spans three distinct execution contexts:
- **MAIN world** (`quest-code.js`, `user-agent-override.js`): Shares the JS runtime, prototypes, and global error handlers with Discord's web client.
- **ISOLATED world** (`quest-home.js`): Shares the DOM with the page but has an isolated JS environment and access to limited `chrome.*` APIs.
- **Service worker** (`background.js`): Holds privileged extension APIs (`chrome.scripting`, `chrome.runtime`).

Treat every boundary crossing—`window.postMessage`, `chrome.runtime.onMessage`, Discord webpack internals, network responses, URLs, and page DOM—as **untrusted input**. TypeScript types *do not* exist at runtime.

### 2. Hunting for Security Vulnerabilities
- **Privilege escalation & injection**: Check `background/` handlers for strict action allowlists and sender validation (`sender.tab`, origin/URL). Flag any path where page-controlled or message-controlled data influences script injection, dynamic code execution, or privileged extension APIs.
- **Cross-world message spoofing**: Verify that `window.postMessage` listeners validate `event.source`, message discriminator, and runtime payload types before updating state or triggering actions. Because the page shares `window`, any script in the MAIN world can forge messages.
- **DOM XSS & unsafe sinks**: Trace all runtime-sourced data (Discord store values, API responses, URL parameters, stored state) to DOM sinks. Flag HTML/script injection sinks (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, inline handlers) and unvalidated `href`/`src` attributes (`javascript:` / `data:` schemes).
- **Manifest, permissions & network scope**: Audit `public/manifest.json`, `public/rules.json`, and build scripts for least privilege—no unnecessary permissions, overly broad `host_permissions`/`matches`, header-modification rules leaking beyond Discord origins, or unintended outbound network requests.
- **Detection & operational safety**: Flag uncaught exceptions or unhandled promise rejections in MAIN-world scripts (which page telemetry/error hooks can capture), inconsistent header vs. JS environment spoofing, and aggressive or unpaced API request patterns.

### 3. Hunting for Bad Logic & Runtime Bugs
- **Unvalidated external shapes**: Reverse-engineered Discord internals and API payloads can omit fields or change types. Check for missing nullish checks, unvalidated numeric values (`NaN`, `Infinity`, `<= 0`), and invalid arguments to shared utilities.
- **Async control flow & error handling**: Trace every `async` path to its entry point. Check for unhandled rejections, locks or flags not released in `finally`, retry loops that hammer permanent failures or ignore backoff headers, and race conditions across concurrent operations.
- **State, lifecycle & event hygiene**: In SPA content scripts, trace initialization, disposal, re-initialization, and route transitions end-to-end. Check for:
  - Duplicate execution (e.g., overlapping observers and navigation events firing twice).
  - Leaked listeners, observers, timers, or state subscriptions not cleaned up on teardown.
  - Global listeners acting outside their intended route, focus, or input context.
  - Divergent predicates or assumptions across sibling modules managing the same feature.
- **Cross-browser & build parity**: Check that changes to manifests, DNR rules, constants, or scripts behave consistently across both Chromium and Firefox targets and stay aligned with `PROJECT.ini`.

### 4. Audit Workflow
1. Review both commit history and unstaged working-tree changes separately to understand intent and avoid reporting already-resolved issues.
2. Read modified files—and their callers, subscribers, and sibling modules—in full rather than auditing diff hunks in isolation.
3. Trace untrusted inputs from entry point to sink and trace state mutations across world boundaries and navigation transitions.
4. Verify statically with `npm run typecheck`, `npm run build`, and `npm test` (add/update browser-free tests in `tests/` for logic changes; never live-debug against Discord).

## CI/CD

### Build Workflow (`.github/workflows/build.yml`)
Triggers on push to master and pull requests:
1. Checkout, Node 24, `npm ci`
2. `npm run build` (builds both browsers via `--all`)
3. `npm run package:chrome` && `npm run package:firefox`
4. Verifies artifacts with `unzip -l`
5. Uploads Chrome and Firefox ZIPs as artifacts

`npm run build` includes typecheck; CI also runs `npm test` (`.github/workflows/build.yml`).

### Release Workflow (`.github/workflows/release.yml`)
Triggers on published GitHub releases:
1. Checkout, Node 24, `npm ci`
2. `npm run build:prod` (production build, both browsers)
3. `npm run package:chrome && npm run package:firefox`
4. Validates exactly 2 ZIP files (`QuestFlow-v*-chrome.zip`, `QuestFlow-v*-firefox.zip`)
5. Uploads to release assets via `softprops/action-gh-release@v2`

## Gotchas

- **Firefox**: install the flat ZIP (`package:firefox` auto-enables `--flat`) and set `xpinstall.signatures.required = false` for unsigned installs. The manifest targets Firefox 142.0+ (`questflow@ryumii.dev`); standard Stable/Beta still require signing, so use `about:debugging` for temporary loads.
- **Discord internals change frequently** — `src/discord/modules.ts` and the `UserStore` module-ID fast path in `current-user.ts` (`287809`) may need updates.
- **Account risk**: Discord has suspended accounts for quest automation.
- **TypeScript strict**: `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`.
- **ESM in background**: `background.js` uses `format: "esm"`; content scripts use IIFE.
- **Tests are browser-free**: `npm test` runs `node:test` via `tsx` using `tsconfig.test.json`; fakes live in `tests/helpers/fakes.ts`. Do not add jsdom/vitest or live-Discord tests.
- **`dist/` is disposable**: every build deletes it and regenerates manifests; never hand-edit anything under `dist/`.
- **`--all` output**: `dist/chrome/` + `dist/firefox/`; single-browser builds output to `dist/` root.
- **Packaging target**: plain `npm run package` packages the `dist/` root; after `--all` that includes both browser folders. Use `package:chrome` / `package:firefox`.
- **Dual-build manifest**: standalone `build:manifest` writes to `dist/` by default; pass `--output dist/chrome` or `--output dist/firefox`.
- **Quest concurrency cap**: quests run via `TaskQueue` with `QUEST_MAX_CONCURRENCY` (3); do not replace with unconstrained `Promise.all`.
- **Heartbeat serialization**: heartbeat POSTs are serialized per quest key (`stream_key`/`application_id`, fallback quest ID) with `QUEST_HEARTBEAT_MIN_SPACING` (2s); do not bypass `scheduleHeartbeatRequest` or parallelize them.
- **Version source of truth** is `PROJECT.ini`, not `package.json` (which stays `0.0.0`).
- **DNR UA single source**: `public/rules.json` carries a JSONC comment; the build syncs its User-Agent from `ELECTRON_USER_AGENT` and strips comments so `dist/*/rules.json` stays strict JSON.

## License

GPL-3.0-only — see `LICENSE` file.
