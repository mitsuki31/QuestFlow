<p align="center">
  <img alt="QuestFlow icon" align="center" src="./assets/icon.png" width="120">
</p>

<h1 align="center">QuestFlow</h1>
<p align="center">A Manifest V3 browser extension for automating and managing supported Discord quests.</p>

<p align="center">
  <a href="https://github.com/mitsuki31/QuestFlow/releases/latest">
    <img alt="Latest release" src="https://img.shields.io/github/v/release/mitsuki31/QuestFlow?style=flat-square&amp;label=release&amp;color=5865F2">
  </a>
  <a href="https://github.com/mitsuki31/QuestFlow/actions/workflows/build.yml">
    <img alt="Build status" src="https://img.shields.io/github/actions/workflow/status/mitsuki31/QuestFlow/build.yml?branch=master&amp;style=flat-square&amp;label=build">
  </a>
  <a href="./LICENSE">
    <img alt="License: GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-blue?style=flat-square">
  </a>
  <a href="./public/manifest.json">
    <img alt="Manifest V3" src="https://img.shields.io/badge/manifest-V3-5865F2?style=flat-square">
  </a>
  <a href=".nvmrc">
    <img alt="Node.js 24.2+" src="https://img.shields.io/badge/node-24.2%2B-339933?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white">
  </a>
  <a href="tsconfig.json">
    <img alt="TypeScript dependency" src="https://img.shields.io/github/package-json/dependency-version/mitsuki31/QuestFlow/dev/typescript?style=flat-square&amp;label=TypeScript&amp;color=3178C6">
  </a>
  <a href="scripts/build.ts">
    <img alt="Bundled with esbuild" src="https://img.shields.io/badge/bundled%20with-esbuild-FFCF00?style=flat-square">
  </a>
</p>

<p align="center">
  <a href="#features">Features</a> &nbsp;&bull;&nbsp;
  <a href="#supported-browsers">Supported Browsers</a> &nbsp;&bull;&nbsp;
  <a href="#installation">Installation</a> &nbsp;&bull;&nbsp;
  <a href="#how-it-works">How it Works</a> &nbsp;&bull;&nbsp;
  <a href="#android-installation">Android</a> &nbsp;&bull;&nbsp;
  <a href="#technical-details">Technical Details</a>
</p>

<p align="center">
  <a href="./NOTICE.md">Author Notice</a> &nbsp;&bull;&nbsp;
  <a href="./PRIVACY.md">Privacy Policy</a> &nbsp;&bull;&nbsp;
  <a href="./LICENSE">License (GPL-3.0)</a>
</p>

| Active Quests | History Quests |
| --- | --- |
| ![Active quests](./docs/overview-1.png) | ![History quests](./docs/overview-2.png) |

---

## What is QuestFlow?

QuestFlow is a Manifest V3 browser extension for Chromium and Firefox that automates supported Discord quests. It runs accepted quests concurrently through a bounded queue, reports live progress in an in-page panel, and keeps per-account completion history locally.

> [!WARNING]
> **USE THIS EXTENSION AT YOUR OWN RISK**
>
> This extension automates Discord quest activities and may conflict with Discord's Terms of Service. Use it at your own discretion. You are responsible for any consequences resulting from its use, including potential account restrictions or bans.

> [!IMPORTANT]
> This repository is intended for educational purposes and security research. It demonstrates the use of browser APIs, user-agent spoofing, and related browser-extension techniques. You are responsible for ensuring that your use of this software complies with applicable terms and policies.

---

## Features

- **Bounded concurrency** — runs up to three quests at once through a task queue, keeping API traffic paced while processing multiple quests.
- **Video and heartbeat automation** — advances video progress incrementally and sends paced heartbeats for desktop, streaming, and activity quests, with retry backoff and `Retry-After` handling.
- **In-page controls** — floating **Run Quests** button and expandable panel with **Active quests** and **History** tabs, live progress, task-type badges, author credits, and an `Alt+Q` panel toggle.
- **Per-account history** — resolves the current Discord account and records completed quests per account in `localStorage` (deduplicated, sorted, capped at 200 entries), with an in-memory fallback when account detection or storage is unavailable.
- **Desktop presentation** — mimics Discord's desktop client through declarative request-header rules and MAIN-world `navigator` overrides.
- **Diagnostics** — bounded in-memory logging with JSON/text export, extension-version logging at startup, Chrome user-agent drift warnings, and a **Copy logs** button with clipboard fallback and status feedback.

## What It Does

QuestFlow hooks into Discord's web client and automatically completes the requirements for supported active quests. It works with:

- Video watching quests (`WATCH_VIDEO`, `WATCH_VIDEO_ON_MOBILE`)
- Desktop game playing (`PLAY_ON_DESKTOP`)
- Desktop streaming (`STREAM_ON_DESKTOP`)
- Activity playing (`PLAY_ACTIVITY`)

The extension spoofs your user-agent to make Discord think you're using the desktop app, which is required for some quest types to work properly. Supported quests are processed concurrently, with at most three running at a time.

### Extension Workflow

![QuestFlow workflow](./docs/workflow.svg)

<details>
<summary>Workflow Details</summary>

1. **`quest-home.js` loads** at `document_idle` on `discord.com` and `canary.discord.com`. On `/quest-home`, `/quests`, and `/quests/*`, it mounts the **Run Quests** button and quest panel.
2. **You click Run Quests** — the content script asks `background.js` to inject the automation script. The background sets `window.__QUEST_VERSION` and injects `quest-code.js` into Discord's MAIN world.
3. **`quest-code.js` waits for Discord's webpack runtime**, resolves the quest, channel, and API stores plus the current account ID, and filters to accepted quests that are not completed, not expired, and have a supported task.
4. **Quest state is initialized and queued** — up to three quests run concurrently through a `TaskQueue`.
5. **Quest APIs are called**:
   - Video quests POST incremental timestamps to `/quests/{id}/video-progress` until the target or completion is reached.
   - Heartbeat quests (`PLAY_ON_DESKTOP`, `STREAM_ON_DESKTOP`, `PLAY_ACTIVITY`) POST to `/quests/{id}/heartbeat` on a paced loop, with heartbeat requests serialized per quest key and a terminal heartbeat after completion.
   - Retryable failures use exponential backoff with jitter; rate-limit responses honor `Retry-After`; non-retryable client errors fail the quest.
6. **Progress travels over `window.postMessage`** with the `DISCORD_QUEST_COMPLETER` envelope. `quest-home.js` validates messages, updates the panel, and records completions in per-account history. Diagnostic logs are drained into `QUEST_LOG` messages.
7. **Account probe** — `account-code.js` runs in the MAIN world to identify the current Discord account. If it cannot be resolved, active quests still run, but history stays in memory for that page.

</details>

## Supported Browsers

| Browser | Browser Engine | Supported Edition | Tested |
| ------------- | -------------- | ----------------- | :----: |
| Google Chrome | Chromium | All editions | ✅ |
| Microsoft Edge | Chromium | All editions | ✅ |
| Brave Browser | Chromium | All editions | ✅ |
| Zen Browser | Firefox | Stable | ✅ |
| Mozilla Firefox | Firefox | Developer Edition | ❌ |
| Mozilla Firefox | Firefox | Nightly | ✅ |
| Mozilla Firefox | Firefox | ESR | ❌ |

> [!IMPORTANT]
> **Zen Browser and Firefox users:** If you're installing an unsigned extension, you may need to disable extension signature verification first.
>
> 1. Open `about:config` in your browser.
> 2. Search for `xpinstall.signatures.required`.
> 3. If your browser supports changing this preference, set it to `false`.
> 4. Restart your browser if necessary.
>
> **Note:** This setting cannot be used to disable signature enforcement in standard Firefox Stable and Beta releases. Extensions must be signed by Mozilla in these editions. You can use temporary installation through `about:debugging` for development and testing.

## Requirements

- Chromium-based browser or Firefox-based browser
- A Discord account with quests available
- Accepted quests on the `/quest-home` or `/quests` page
- Node.js 24.2+ when building from source

## Installation

The extension can be installed in two ways.

### From GitHub Releases (Recommended)

1. Open the [**latest release**](https://github.com/mitsuki31/QuestFlow/releases/latest) and download the ZIP archive for your browser from the **Assets** section.

#### For Chromium-based Browsers

2. Download the ZIP archive with the `-chrome` suffix.
3. Extract the downloaded ZIP archive.
   - For Windows (using WinRAR), use the **Extract Here** option.
   - For Linux (using `unrar`): `unrar x <file.zip>`
4. Open your Chromium-based browser and navigate to `chrome://extensions/`.
5. Enable **Developer mode**.
6. Click **Load unpacked** and select the extracted extension folder.

#### For Firefox-based Browsers

2. Download the ZIP archive with the `-firefox` suffix.
3. Open Firefox and navigate to `about:addons`.
4. Click the gear icon to open the settings menu, then select **Install Add-on From File...**.
5. Select the downloaded ZIP archive.

### From Source

> [!NOTE]
> This method requires Node.js **24.2 or later**. The recommended version is pinned in `.nvmrc` (`v26.13`); CI builds on Node 24.

1. Clone or download this repository.
2. Navigate to the project directory and run `npm ci` to install the locked dependencies.
3. Build and package the extension. Build scripts run type checking first and recreate `dist/`.

   **Both browsers:**
   ```bash
   npm run build:prod
   npm run package:chrome
   npm run package:firefox
   ```

   **Chromium only:**
   ```bash
   npm run build:chrome:prod && npm run package
   ```

   **Firefox only:**
   ```bash
   npm run build:firefox:prod && npm run package:flat
   ```

   The generated archive(s) are saved in `dist/`. Building both browsers produces `QuestFlow-v<version>-chrome.zip` and `QuestFlow-v<version>-firefox.zip`.

#### Next Steps for Chromium-based Browsers

4. Extract the generated ZIP archive.
5. Open your Chromium-based browser and navigate to `chrome://extensions/`.
6. Enable **Developer mode**.
7. Click **Load unpacked** and select the extracted extension folder.

#### Next Steps for Firefox-based Browsers

4. Open Firefox and navigate to `about:addons`.
5. Click the gear icon to open the settings menu, then select **Install Add-on From File...**.
6. Select the generated ZIP archive.

## How to Use

1. Go to <https://discord.com/quest-home> or <https://discord.com/quests> in your browser.
   - If redirected to the Discord app, use <https://discord.com/channels/@me> and then open **Quests**.
2. Accept some quests if you haven't already.
3. Look for the **Run Quests** button in the bottom-right corner of a quest page.
4. Click **Run Quests** to start automation.
5. Use the adjacent chevron button to open the quest panel and view progress, quest history, and credits. On quest pages, `Alt+Q` also toggles the panel.
6. Click **Copy logs** in the panel footer to copy recent diagnostic messages when troubleshooting.

The extension automatically detects supported active quests and processes them concurrently, up to three at a time. Quest history is stored locally per account; diagnostic logs remain in memory and are not persisted or transmitted.

### Understanding panel progress

The panel shows progress reported by Discord's quest configuration and APIs. For video quests, a value such as `0s / 112s` is Discord's required quest-progress target, **not** the video's runtime or an estimate of how long the video itself takes to watch. Discord may update this progress with a delay (so don't worry if it looks stuck), and a stalled value means the extension has not received newer quest progress from Discord.

## How It Works

QuestFlow combines Discord web-client internals with standard extension APIs:

- **User-Agent override** — applies declarative request-header rules for Discord origins and overrides `navigator.userAgent` / `navigator.platform` in the MAIN world.
- **Webpack module discovery** — waits for Discord's webpack runtime and locates the quest, channel, guild-channel, API, and user stores by probing exports and known module IDs, with fallbacks when Discord renumbers modules.
- **Quest filtering** — keeps only accepted, uncompleted, unexpired quests that contain a supported task in `taskConfigV2` (falling back to `taskConfig`).
- **Bounded processing** — runs video or heartbeat processors through a `TaskQueue` capped at three concurrent quests. Video steps advance in small increments; heartbeat requests are spaced per quest key (stream key, application ID, or quest ID) with a per-request timeout, jitter, and post-completion terminal calls.
- **Cross-world messaging** — the injected MAIN-world script reports progress through validated `window.postMessage` messages. The isolated content script updates the panel and logger from those messages.
- **Per-account history** — a MAIN-world probe resolves the current account snowflake; completed quests are merged into versioned `localStorage` history with validation, deduplication, and a 200-entry cap.
- **Diagnostics** — logs are retained in a bounded in-memory ring buffer and can be copied or exported as text or JSON.

For streaming quests, you still need at least one other person in the voice channel — the extension can't fake that part.

## Android Installation

To use this extension on Android, pick the guide that matches your browser.

### Lemur Browser (Chromium-based)

1. **Download this Extension** — get the `-chrome` ZIP file from the latest release.
2. **Download Lemur Browser** — [Get it on Google Play](https://play.google.com/store/apps/details?id=com.lemurbrowser.exts)
3. **Open Lemur Browser** and tap the **4 Squares Icon** (on the right side) → select **"Extensions"**.
4. **Enable Developer mode**, then tap **`+ (from .zip/crx/.user.js)`** and select the extension file you downloaded.
5. **Open the Discord Quests Page**: [Quest](https://discord.com/quest-home)
   - Accept at least one quest.
   - Select **"Playing on Desktop"** when accepting a **Playing Games** quest.
6. Tap **`Run Quests`** and wait.
   - If the button doesn't appear, try refreshing the quest page.

> [!NOTE]
> The setup above is for **Lemur Browser** because of its Chromium extension support.
>
> You can use **Firefox Nightly** if you prefer a Firefox-based browser — see the guide below.

### Firefox Nightly for Developers (Firefox-based)

> [!NOTE]
> This guide only applies to **Firefox Nightly** on Android. Firefox Stable, Beta, and ESR do not allow installing unsigned extensions from a file.

1. **Download the Firefox extension** — get the `-firefox` ZIP file from the [latest release](https://github.com/mitsuki31/QuestFlow/releases/latest).
2. **Download Firefox Nightly** — [Get it on Google Play](https://play.google.com/store/apps/details?id=org.mozilla.fenix)
3. **Enable the installation option** — go to **Settings → About Firefox** and tap the Firefox logo 5 times in quick succession.
4. **Install the extension** — go back to the **Settings** main menu, tap **Install Extension from File**, select the ZIP file you downloaded, then confirm with **Add** and **OK**.
5. **Check the extension list** — find QuestFlow in the **Extensions** menu or on the `about:addons` page.
6. **Open the Discord Quests Page**: [Quest](https://discord.com/quest-home)
   - Accept at least one quest.
   - Select **"Playing on Desktop"** when accepting a **Playing Games** quest.
7. Tap **`Run Quests`** and wait.
   - If the button doesn't appear, try refreshing the quest page.

---

## Project History

**QuestFlow** is an independently maintained and substantially modified continuation of the original [**Discord Web Auto Quest Extension**](https://github.com/nvckai/Discord-Web-Auto-Quest-Extension).

The original project was created by [**nvckai**](https://github.com/nvckai) and released under the [GNU General Public License v3.0](./LICENSE).

QuestFlow builds upon that work with a substantial codebase rewrite and architectural improvements, including a migration to TypeScript, bounded concurrent quest processing, improved error handling, structured diagnostics, per-account history, and a reorganized project structure.

Original copyright and license notices are retained where applicable. See [NOTICE.md](./NOTICE.md) for additional attribution and project history.

---

## Technical Details

| | |
| --- | --- |
| **Manifest Version** | V3 (merged Chromium/Firefox source manifest) |
| **Build Tool** | esbuild with TypeScript |
| **Bundling** | Background: ESM; content and injected scripts: IIFE |
| **Target Browsers** | Chromium 120+ and Firefox 142.0+ |
| **Quest Concurrency** | Up to 3 quests at once; heartbeat requests serialized per quest key |
| **Quest History** | Per-account `localStorage` entries, capped at 200 |
| **Tests** | Browser-free `node:test` via `tsx` (`npm test`) |
| **Node.js** | 24.2+ (CI uses Node 24; `.nvmrc` pins v26.13) |
| **Production Builds** | Minified, no source maps |

## Development Scripts

### Testing

| Command | Description |
| ------- | ----------- |
| `test` | Run browser-free unit tests (`node:test` via `tsx`) |

### Type Checking

| Command | Description |
| ------- | ----------- |
| `typecheck` | Run TypeScript type checking for the app and test configs |
| `typecheck:watch` | Run TypeScript type checking in watch mode |

### Build

| Command | Description |
| ------- | ----------- |
| `build` | Build development output for both Chrome and Firefox (`dist/chrome/`, `dist/firefox/`) |
| `build:prod` | Build production output for both browsers |
| `build:watch` | Rebuild both browsers automatically when source files change |
| `build:chrome` | Build development output for Chrome/Chromium (`dist/`) |
| `build:chrome:prod` | Build production Chrome/Chromium output |
| `build:firefox` | Build development output for Firefox (`dist/`) |
| `build:firefox:prod` | Build production Firefox output |
| `build:manifest` | Generate and validate a browser-specific manifest using `--use chrome\|firefox` (standalone default output: `dist/`) |
| `clean` | Remove the `dist/` directory |

Bundling build scripts run `clean` and `typecheck` first, so type errors abort the build and previous `dist/` artifacts are removed.

### Packaging

| Command | Description |
| ------- | ----------- |
| `package` | Package `dist/` as-is into a ZIP while preserving the directory structure; no browser suffix |
| `package:flat` | Package `dist/` into a flattened ZIP with extension files at the archive root |
| `package:chrome` | Package `dist/chrome/` into `QuestFlow-v<version>-chrome.zip` (non-flat) |
| `package:firefox` | Package `dist/firefox/` into `QuestFlow-v<version>-firefox.zip` (auto-flat) |

---

## Disclaimer

QuestFlow is not affiliated with, endorsed by, or sponsored by Discord Inc. Discord is a trademark of Discord Inc.
