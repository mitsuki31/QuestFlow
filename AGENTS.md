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
│   └── messaging.ts      # postMessage bridge quest-code ↔ quest-home
├── userscript/           # Runs at document_start in MAIN world
│   ├── user-agent-override.ts  # Overrides navigator.userAgent/platform
│   └── user-agent-check.ts     # Duplicate (kept for compatibility)
├── constants.ts          # Shared constants (User-Agent, endpoints, SUPPORTED_TASKS)
├── types.ts              # All TypeScript interfaces
└── utils.ts              # sleep(), questUrl() helpers
```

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
| `firefox/background.js` | ESM | Service worker (Firefox) |
| `firefox/quest-home.js` | IIFE | Content script on quest pages |
| `firefox/quest-code.js` | IIFE | Injected into MAIN world via `chrome.scripting` |
| `firefox/account-code.js` | IIFE | Account identity probe injected into MAIN world |
| `firefox/user-agent-override.js` | IIFE | Runs at `document_start` in MAIN world |
| `firefox/manifest.json` | JSON | Firefox Manifest V3 |
| `firefox/rules.json` | JSON | Declarative Net Request rules |

Single-browser builds output directly to `dist/` (default: Chrome).

### Data Flow

1. **User visits `discord.com/quest-home`** → `quest-home.js` loads, creates "Run Quests" button
2. **User clicks button** → `background.js` receives `executeQuestCode` message
3. **Background injects `quest-code.js`** into the tab's MAIN world via `chrome.scripting.executeScript`
4. **`quest-code.js` waits for Discord's webpack runtime**, extracts `webpackRequire`
5. **Finds Discord internal modules** (`QuestsStore`, `ChannelStore`, `GuildChannelStore`, API module)
6. **Filters active, uncompleted, supported quests** → initializes `QuestStateI[]`
7. **Runs all quests in parallel** via `Promise.all` → each quest loops calling API until complete
8. **Progress updates (including task type) sent via `window.postMessage`** → received by `quest-home.js` → updates UI panel

## Development Commands

```bash
# Type checking
npm run typecheck           # One-off
npm run typecheck:watch     # Watch mode

# Development builds (sourcemaps, no minify)
npm run build               # Build ALL browsers (--all) → dist/chrome/ + dist/firefox/
npm run build:watch         # Watch mode rebuild (ALL browsers via --all)
npm run build:chrome        # Build Chrome only + manifest
npm run build:firefox       # Build Firefox only + manifest

# Production builds (minified, no sourcemaps)
npm run build:prod          # Build ALL browsers (--all) → dist/chrome/ + dist/firefox/
npm run build:chrome:prod   # Build Chrome production only
npm run build:firefox:prod  # Build Firefox production only

# Manifest generation (run after build if needed)
npm run build:manifest -- --use chrome [--minify] [--output <dir>]
npm run build:manifest -- --use firefox [--minify] [--output <dir>]

# Packaging (creates ZIP in dist/)
npm run package             # Chrome (non-flat, with base directory)
npm run package:flat        # Firefox (flat, contents at ZIP root)
npm run package:chrome      # Explicit Chrome package
npm run package:firefox     # Explicit Firefox package (auto-flat)
```

**Production workflow:**
```bash
# Chromium (Chrome, Edge, Brave, etc.) — unflattened ZIP for folder import
npm run build:chrome:prod && npm run package:chrome

# Firefox (Zen Browser, etc.) — flat ZIP for direct .zip install
npm run build:firefox:prod && npm run package:firefox

# Both browsers (CI workflow)
npm run build:prod && npm run package:chrome && npm run package:firefox
```

## Testing & Debugging

Browser-free unit tests live in `tests/` (mirrors `src/`), run with `npm test` (`tsx --tsconfig tsconfig.test.json --test tests/**/*.test.ts`, built-in `node:test` via tsx). Tests typecheck under `tsconfig.test.json` (extends `tsconfig.json`, strict settings) with the `#/*` alias mapped to `src/*`; hand-rolled typed fakes live in `tests/helpers/fakes.ts`. No jsdom/vitest/live-Discord tests.

DO NOT debug against discord.com as an AI agent — automated actions may suspend the account.

**Verify:** `npm run typecheck && npm run build && npm test` all green.

## Key Technical Details

### Webpack Module Extraction (`src/discord/webpack.ts`)
`webpackChunkdiscord_app.push([[], {}, require => require])` → obtain `webpackRequire` → pop chunk → validate module count > 10.

### Module Finding (`src/discord/modules.ts`)
Iterate `webpackRequire.c`, check exports at `A`, `Ay`, `ZP`, root, apply type guard filters.

### Quest Processing (`src/content/quest-code/`)
- **Video**: POST `/quests/{id}/video-progress` with incremental timestamps
- **Heartbeat** (play/stream): POST `/quests/{id}/heartbeat` with `stream_key`, poll server progress
- **Retry**: Up to `QUEST_MAX_ATTEMPTS` (100) with `QUEST_CHECK_INTERVAL` (100ms) delay
- **Parallel**: `Promise.all` over all active quests
- **Progress target**: `QuestStateI.secondsNeeded` comes from `taskData.target` and is both the processor's completion target and the panel's progress denominator. It is not a reliable video-runtime or completion-time estimate; do not change it merely to alter presentation.

### User-Agent Spoofing (`src/userscript/user-agent-override.ts`)
Runs at `document_start` in MAIN world. `Object.defineProperty` on `navigator.userAgent` and `navigator.platform` → Electron-like UA string.

Current UA: `discord/1.0.9259 Chrome/148.0.7778.280 Electron/42.11.4`

Update locations:
- `src/constants.ts` → `ELECTRON_USER_AGENT`
- `src/userscript/user-agent-override.ts` (imports from constants)
- `public/rules.json` → DNR rule

### About Merged Manifest V3

Since the manifest file is a merged version of Chromium Manifest V3 and Firefox Manifest V3, the parsed manifest file will be different for both builds.

| Field | Chrome | Firefox |
|-------|--------|---------|
| `background` | `service_worker` | `scripts` array |
| `browser_specific_settings` | Dropped | Kept (gecko ID) |
| `version_name` | Dropped | Kept |

`scripts/build-manifest.ts` strips incompatible fields, replaces specific placeholders.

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
| `scripts/build.ts` | ESBuild config, 4 entry points, `--all` flag for dual-browser output |
| `scripts/build-manifest.ts` | Manifest parser, placeholder replacement from PROJECT.ini, browser-specific field removal |
| `scripts/create-zip.ts` | Production ZIP creation (dist + LICENSE + PRIVACY.md + NOTICE.md) |
| `public/manifest.json` | Source manifest with placeholders & both browser fields |
| `PROJECT.ini` | Single source of truth for build metadata (name, version, description, author, license, repository) |
| `src/constants.ts` | Central constants (User-Agent, endpoints, `SUPPORTED_TASKS`) |
| `src/types.ts` | All TypeScript interfaces (Discord internals, messages, state) |

## Common Development Tasks

### Add New Quest Type
1. Add to `SUPPORTED_TASKS` in `src/constants.ts`
2. Add processing logic in `src/content/quest-code/processor.ts`
3. Update `QuestI` config type in `src/types.ts` if needed
4. Run `npm run typecheck`

### Modify UI
- Button/panel: `src/content/quest-home/button.ts`, `panel.ts`
- Styles: `src/content/quest-home/styles.ts` (single runtime-injected stylesheet)
- Quest list rendering: `src/content/quest-home/quest.ts`
- The panel is non-modal: keep its two native sibling controls independent, preserve Escape/outside-pointer cleanup, and do not add a focus trap.

### Update Version
1. Edit `PROJECT.ini` `[Project] Version`
2. Run `npm run build:prod` (picks up version from PROJECT.ini)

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
4. Verify statically with `npm run typecheck` and `npm run build` (never add unit tests or live-debug against Discord).

## CI/CD

### Build Workflow (`.github/workflows/build.yml`)
Triggers on push to master and pull requests:
1. Checkout, Node 24, `npm ci`
2. `npm run build` (builds both browsers via `--all`)
3. `npm run package:chrome` && `npm run package:firefox`
4. Verifies artifacts with `unzip -l`
5. Uploads Chrome and Firefox ZIPs as artifacts

### Release Workflow (`.github/workflows/release.yml`)
Triggers on published GitHub releases:
1. Checkout, Node 24, `npm ci`
2. `npm run build:prod` (production build, both browsers)
3. `npm run package:chrome && npm run package:firefox`
4. Validates exactly 2 ZIP files (`QuestFlow-v*-chrome.zip`, `QuestFlow-v*-firefox.zip`)
5. Uploads to release assets via `softprops/action-gh-release@v2`

## Gotchas

- **Firefox**: Requires `package:flat` (or `package:firefox` which auto-enables flat) and `xpinstall.signatures.required = false` in `about:config` for unsigned installs
- **Discord internals change frequently** — `modules.ts` may need updates when Discord updates
- **Account risk**: Discord has suspended accounts for quest automation
- **TypeScript strict**: `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess` enabled
- **ESM in background**: `background.js` uses `format: "esm"`; content scripts use IIFE
- **No unit test runner** — only Playwright E2E tests configured
- **Build with `--all`** creates `dist/chrome/` and `dist/firefox/`; single-browser builds output to `dist/`
- **Version source of truth** is `PROJECT.ini`, not `package.json` (package.json version stays at `0.0.0`)

## License

GPL-3.0-only — see `LICENSE` file.
