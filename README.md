# QuestFlow

<img alt="QuestFlow icon" align="left" src="./assets/icon.png" width="120">

QuestFlow is a browser extension that automates supported Discord quests. Start all selected quests with a single action and let them run concurrently, without manually watching videos or launching games.

[![Book](https://api.iconify.design/mdi/file-document-alert.svg?width=1em&color=white) Author Notice](./NOTICE.md) &nbsp;&bull;&nbsp;
[![License](https://api.iconify.design/ic/round-privacy-tip.svg?width=1em&color=white) Privacy Policy](./PRIVACY.md) &nbsp;&bull;&nbsp;
[![License](https://api.iconify.design/catppuccin/license.svg?width=1em) License (GPL v3.0)](./LICENSE)

> [!WARNING]
> **USE THIS EXTENSION AT YOUR OWN RISK**
>
> This extension automates Discord quest activities and may conflict with Discord's Terms of Service. Use it at your own discretion. You are responsible for any consequences resulting from its use, including potential account restrictions or bans.

> [!IMPORTANT]
> This repository is intended for educational purposes and security research. It demonstrates the use of browser APIs, user-agent spoofing, and related browser-extension techniques. You are responsible for ensuring that your use of this software complies with applicable terms and policies.

---

## Features

| Active Quests | History Quests |
| --- | --- |
| ![Active quests](./docs/overview-1.png) | ![History quests](./docs/overview-2.png) |

- Concurrent quest processing, allowing multiple selected quests to run simultaneously.
- Improved processing logic, error handling, and overall reliability.
- Reorganized project structure with clearer separation of responsibilities, making future development and maintenance easier.
- Featured floating controls with an expandable quest panel, live progress updates, quest-type badges, and author credits.
- Structured diagnostic logging with bounded in-memory retention and JSON/text export for troubleshooting.
- Extension version logging during content-script initialization to make version-specific issues easier to diagnose.
- **Copy logs** button in the quest panel, with a clipboard fallback and success/failure status feedback.

## About This Project

**QuestFlow** is an independently maintained and substantially modified continuation of the original [**Discord Web Auto Quest Extension**](https://github.com/nvckai/Discord-Web-Auto-Quest-Extension).

The original project was created by [**nvckai**](https://github.com/nvckai) and released under the [GNU General Public License v3.0](./LICENSE).

QuestFlow builds upon that work with a substantial codebase rewrite and architectural improvements, including a migration to TypeScript, concurrent quest processing, improved error handling, and a reorganized project structure.

Original copyright and license notices are retained where applicable. See [NOTICE](./NOTICE) for additional attribution and project history.

## What It Does

This extension hooks into Discord's quest system and automatically completes the requirements for all active quests sequentially. It works with:

- Video watching quests (`WATCH_VIDEO`, `WATCH_VIDEO_ON_MOBILE`)
- Desktop game playing (`PLAY_ON_DESKTOP`)
- Desktop streaming (`STREAM_ON_DESKTOP`)
- Activity playing (`PLAY_ACTIVITY`)

The extension spoofs your user-agent to make Discord think you're using the desktop app, which is required for some quest types to work properly. It processes supported active quests concurrently.

### Extension Workflow

![QuestFlow workflow](./docs/workflow.svg)

## Supported Browsers

| Browser | Browser Engine | Supported Edition | Tested |
| ------------- | -------------- | ----------------- | :----: |
| Google Chrome | Chromium | All editions | ✅ |
| Microsoft Edge | Chromium | All editions | ❌ |
| Brave Browser | Chromium | All editions | ✅ |
| Zen Browser | Firefox | Stable | ✅ |
| Mozilla Firefox | Firefox | Developer Edition | ❌ |
| Mozilla Firefox | Firefox | Nightly | ❌ |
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

## Installation

The extension can be installed in two ways:

### From GitHub Releases (Recommended)

1. Download the appropriate ZIP archive from the **Assets** section.
   - [**Go to the latest release**](https://github.com/mitsuki31/QuestFlow/releases/latest)

#### For Chromium-based Browsers

2. Download the ZIP archive with the `-chrome` suffix.
3. Extract the downloaded ZIP archive.
   - For Windows (using WinRAR) please use **Extract Here** option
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
> This method requires Node.js v20 or later. However, the recommended Node.js version is specified in the `.nvmrc` file. Make sure you have the appropriate version installed.

1. Clone or download this repository.
2. Navigate to the project directory and run `npm install` to install the required dependencies.
3. Choose the appropriate commands for your browser:
   - **Chromium** (Chrome, Edge, Brave, etc.):
     ```bash
     npm run build:chrome && npm run package
     ```
   - **Firefox** (Mozilla Firefox, Zen Browser, etc.):
     ```bash
     npm run build:firefox && npm run package:flat
     ```

The generated ZIP archive will be saved in the `dist/` directory.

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

1. Go to <https://discord.com/quest-home> in your browser
    - If redirected to Discord app, use this link instead: <https://discord.com/channels/@me>
    - After that, go to **Quests**
2. Accept some quests if you haven't already
3. Look for the **"Run Quests"** button in the bottom-right corner
4. Click **Run Quests** to start automation
5. Use the adjacent chevron button to open the quest panel and view quest progress and credits
6. Click **Copy logs** in the panel footer to copy recent diagnostic messages when troubleshooting

The extension will automatically detect all your active quests and start processing them simultaneously. Diagnostic logs remain in memory and are not persisted or transmitted.

### Understanding panel progress

The panel shows progress reported by Discord's quest configuration and APIs. For video quests, a value such as `0s / 112s` is Discord's required quest-progress target, **not** the video's runtime or an estimate of how long the video itself takes to watch. Discord may update this progress with a delay (so don't worry if it looks stuck), and a stalled value means the extension has not received newer quest progress from Discord.

## Requirements

- Chromium-based browser or Firefox-based browser
- A Discord account with quests available
- Accepted quests on the `quest-home` page

## How It Works

The extension uses advanced techniques:

- **User-Agent override**: Modifies HTTP headers and navigator properties to mimic Discord desktop
- **Webpack module injection**: Hooks into Discord's internal stores (`QuestsStore`, `RunningGameStore`, etc.)
- **Quest processing**: Runs supported active quests concurrently and reports their progress to the panel
- **API spoofing**: Intercepts quest progress updates and sends fake data
- **Smart detection**: Filters quests by expiration and completion status
- **Structured diagnostics**: Records quest automation and content-script events in bounded in-memory logs, including the extension version at startup; the panel can export its local diagnostics as plain text

For streaming quests, you still need at least one other person in the voice channel - the extension can't fake that part.

## Mobile Version Supported (Android)

To use this extension on Android, pick the guide that matches your browser.

### Lemur Browser (Chromium-based)

1. **Download this Extension** - Get the ZIP file from the latest release
2. **Download Lemur Browser** - [Get it on Google Play](https://play.google.com/store/apps/details?id=com.lemurbrowser.exts)
3. **Open Lemur Browser** and tap the **4 Squares Icon** (on the right side) → select **"Extensions"**
4. **Enable Developer mode**, then tap **`+ (from .zip/crx/.user.js)`** and select the extension file you downloaded
5. **Open the Discord Quests Page**: [Quest](https://discord.com/quest-home)
   - Accept at least one quest
   - Select **"Playing on Desktop"** (when accepting **Playing Games** quest)
6. Tap **`Run Quests`** button and just wait!
   - If the button doesn't appear, try refreshing the quest page again

> [!NOTE]  
> The setup above is for **Lemur Browser** because of its Chromium extension support.
>
> You can use **Firefox Nightly** if you prefer a Firefox-based browser - see the guide below.

### Firefox Nightly for Developers (Firefox-based)

> [!NOTE]  
> This guide only applies to **Firefox Nightly** on Android. Firefox Stable, Beta, and ESR do not allow installing unsigned extensions from a file.

1. **Download the Firefox extension** - Get the `-firefox` ZIP file from the [latest release](https://github.com/mitsuki31/QuestFlow/releases/latest)
2. **Download Firefox Nightly** - [Get it on Google Play](https://play.google.com/store/apps/details?id=org.mozilla.fenix)
3. **Enable the installation option** - Go to **Settings → About Firefox** and tap the Firefox logo 5 times in quick succession
4. **Install the extension** - Go back to the **Settings** main menu, tap **Install Extension from File**, select the ZIP file you downloaded, then confirm with **Add** and **OK**
5. **Check the extension list** - Find QuestFlow in the **Extensions** menu or on the `about:addons` page
6. **Open the Discord Quests Page**: [Quest](https://discord.com/quest-home)
   - Accept at least one quest
   - Select **"Playing on Desktop"** (when accepting **Playing Games** quest)
7. Tap **`Run Quests`** button and just wait!
   - If the button doesn't appear, try refreshing the quest page again

---

## Technical Details

| | |
| --- | --- |
| **Manifest Version** | V3 |
| **Build Tool** | ESBuild with TypeScript support |
| **Bundling** | All source files bundled into single IIFE modules |
| **Target Browser** | Chromium 120+ and/or Firefox 142.0+ |
| **File Size** | Optimized production builds with no source maps (&lt;500kB) |

## Development Scripts

### Type Checking

| Command | Description |
| ------- | ----------- |
| `typecheck` | Run TypeScript type checking |
| `typecheck:watch` | Run TypeScript type checking in watch mode |

### Build

| Command | Description |
| ------- | ----------- |
| `build` | Build the extension for development (both Chrome and Firefox) |
| `build:prod` | Build the extension for production (both Chrome and Firefox) |
| `build:watch` | Rebuild the extension automatically when source files change |
| `build:chrome` | Build the extension for Chrome and Chromium-based browsers |
| `build:chrome:prod` | Build the Chrome/Chromium extension for production |
| `build:firefox` | Build the extension for Firefox |
| `build:firefox:prod` | Build the Firefox extension for production |
| `build:manifest` | Generate and validate the browser-specific manifest using the `--use` argument |
| `clean` | Clean up `dist/` directory |

### Packaging

| Command | Description |
| ------- | ----------- |
| `package` | Package build artifacts into a ZIP archive while preserving the directory structure |
| `package:flat` | Package build artifacts into a flattened ZIP archive, placing extension files at the archive root |
| `package:chrome` | Package build artifacts into a ZIP archive with Chromium configuration |
| `package:firefox` | Package build artifacts into a ZIP archive with Firefox configuration |
