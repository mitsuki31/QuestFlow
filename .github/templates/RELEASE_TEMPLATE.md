<!--
  QuestFlow — GitHub Release Notes Template

  Usage for Maintainers:
  1. Ensure `Version` in `PROJECT.ini` matches the target release version.
  2. Create and push an annotated tag:
       git tag -a v{version} -m "Release QuestFlow v{version}"
       git push origin v{version}
  3. Copy the Markdown below (excluding this comment block) into the GitHub Release description.
  4. Replace all placeholders:
     - `{version}`      : Target release version without the 'v' prefix (e.g., 1.1.0)
     - `{prev_version}` : Previous release version for the compare link (e.g., 1.0.0)
                          For the initial release, replace the compare URL with:
                          https://github.com/mitsuki31/QuestFlow/commits/v{version}
  5. Fill in the "What's Changed" section and update the "Tested" column in
     "Supported Browsers" if browser test coverage changed.
  6. Publish the release — `.github/workflows/release.yml` will automatically build
     and attach `QuestFlow-v{version}-chrome.zip` and `QuestFlow-v{version}-firefox.zip`.
-->

<!--[TEMPLATE::BEGIN]-->

# QuestFlow v{version}

## What's Changed

...

**Full Changelog**: https://github.com/mitsuki31/QuestFlow/compare/v{prev_version}...v{version}

---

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

Download the appropriate ZIP archive for your browser from the **Assets** section below.

### For Chromium-based Browsers

1. Download the ZIP archive with the `-chrome` suffix (`QuestFlow-v{version}-chrome.zip`).
2. Extract the downloaded ZIP archive.
   - For Windows (using WinRAR), use the **Extract Here** option.
   - For Linux (using `unrar`): `unrar x <file.zip>`
3. Open your Chromium-based browser and navigate to `chrome://extensions/`.
4. Enable **Developer mode**.
5. Click **Load unpacked** and select the extracted extension folder.

### For Firefox-based Browsers

> [!NOTE]
> Please ensure you have disabled signature enforcement in `about:config` before installing the extension.

1. Download the ZIP archive with the `-firefox` suffix (`QuestFlow-v{version}-firefox.zip`).
2. Open your Firefox-based browser and navigate to `about:addons`.
3. Click the gear icon to open the settings menu, then select **Install Add-on From File...**.
4. Select the downloaded ZIP archive.

<!--[TEMPLATE::END]-->
