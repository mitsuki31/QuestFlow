# Privacy Policy

**QuestFlow**

**Last Updated:** November 21, 2026

## 1. Introduction

This Privacy Policy describes how QuestFlow ("QuestFlow," "the Extension," "we," "us," or "our") handles information when you install or use the QuestFlow browser extension.

QuestFlow is a browser extension that automates supported Discord quest activities. It operates within the user's browser and interacts directly with Discord's website and services to retrieve quest-related information, submit quest progress requests, and display processing status.

QuestFlow is designed to minimize data handling. The Extension does not operate a remote backend, analytics platform, advertising service, or user-data collection system.

**Important:** Although QuestFlow does not send user data to its maintainer, it does communicate directly with Discord as part of its functionality. This communication is described in this Privacy Policy.

This Privacy Policy applies solely to QuestFlow. It does not govern Discord, your browser, or any other third-party service.

## 2. Information Accessed and Processed

QuestFlow accesses and processes limited information necessary to provide its quest automation functionality.

### 2.1. Quest-Related Information

When operating on supported Discord pages, the Extension accesses quest-related information exposed by Discord's web application. This may include:

- Quest identifiers and task types.
- Quest availability and completion status.
- Progress values and other information required to monitor quest execution.

This information is processed locally within the browser to identify available quests, manage processing, and display relevant information in the Extension's user interface.

### 2.2. Information Transmitted to Discord

QuestFlow submits requests directly to Discord's own API endpoints to perform quest-related operations. Depending on the quest type, these requests may include:

- Quest identifiers.
- Video progress information.
- Quest heartbeat or activity progress information.

The Extension currently uses Discord endpoints such as:

- `https://discord.com/api/v9/quests/{id}/video-progress`
- `https://discord.com/api/v9/quests/{id}/heartbeat`

These requests are made from the user's browser to Discord over HTTPS. They may use the user's existing authenticated Discord session, as required by Discord's web application.

As part of normal network communication, Discord may receive request metadata, including the User-Agent header, IP address, and other information associated with the browser request. QuestFlow modifies the User-Agent header for Discord requests to identify the browser as the Discord Electron desktop client.

Discord independently determines how it processes, stores, and uses information received through its services. Those practices are governed by [Discord's Privacy Policy](https://discord.com/privacy).

### 2.3. Diagnostic Information

QuestFlow may write diagnostic messages to the browser's developer console for troubleshooting and debugging purposes.

These messages remain within the user's browser and are not transmitted to the QuestFlow maintainer through the Extension. The browser may retain console output according to its own behavior and settings.

QuestFlow does not intentionally collect or transmit diagnostic information through remote logging or crash-reporting services.

## 3. Local Processing and Data Storage

QuestFlow performs its operations within the user's browser.

The Extension:

- Processes quest-related information locally to provide its functionality.
- Does not operate a remote server or backend for collecting or processing user information.
- Does not transmit quest-related information, diagnostic messages, or usage telemetry to the QuestFlow maintainer.
- Does not use analytics, advertising, tracking, or remote crash-reporting services.
- Does not intentionally persist user or quest information through `localStorage`, `sessionStorage`, or browser extension storage APIs.

Temporary operational information may be held in browser memory while the Extension is active. Such information is used to manage quest processing and update the user interface.

Uninstalling or disabling the Extension prevents its continued operation but does not delete information previously transmitted to Discord.

## 4. How QuestFlow Uses Information

Information accessed by the Extension is used exclusively to provide its stated functionality, including:

- Identifying available Discord quests.
- Accessing quest-related state and progress information.
- Submitting the necessary quest progress and heartbeat requests to Discord.
- Managing concurrent quest processing.
- Displaying quest status, progress indicators, and diagnostic information within the Extension interface.

QuestFlow does not use this information for advertising, profiling, marketing, user tracking, or purposes unrelated to its functionality.

## 5. Third-Party Services and Data Sharing

### 5.1. Discord

Discord is the only external service with which QuestFlow intentionally communicates as part of its core functionality.

Quest-related requests are sent directly from the user's browser to Discord. The QuestFlow maintainer does not operate an intermediary server and does not receive the information contained in those requests through the Extension.

Discord's handling of information is independent of QuestFlow and is subject to Discord's own privacy practices and applicable terms.

For further information, refer to [Discord's Privacy Policy](https://discord.com/privacy).

### 5.2. Other Third Parties

QuestFlow does not integrate with or transmit information to third-party analytics providers, advertising networks, data brokers, tracking platforms, or external logging services.

The Extension does not sell, rent, or otherwise disclose user information to third parties.

## 6. Browser Permissions

QuestFlow requests browser permissions necessary to perform its intended functionality. Depending on the browser and distributed build, the permissions may include:

| Permission | Purpose |
|---|---|
| `https://discord.com/*` (Host Permission) | Allows the Extension to operate on Discord pages, access the required page context, and apply request-header modifications within the permitted scope. |
| `scripting` | Allows the Extension to inject its quest automation script into the active Discord tab, including the page's MAIN execution world, to access Discord's internal quest-related modules. |
| `activeTab` | Allows the Extension to obtain and target the currently active tab when script injection is required. |
| `declarativeNetRequestWithHostAccess` | Allows the Extension to apply the required User-Agent request-header modification to requests directed to Discord, subject to the applicable host permissions and browser rules. |

These permissions are used to implement QuestFlow's advertised functionality. They are not intended to collect browsing history, monitor activity on unrelated websites, or transmit information to the QuestFlow maintainer.

## 7. Data Retention and Deletion

The QuestFlow maintainer does not operate a database or remote storage system for retaining information accessed by the Extension. Accordingly, the maintainer does not maintain a collection of user accounts, quest histories, or usage records obtained through QuestFlow.

Temporary information held in browser memory is subject to the browser session and Extension lifecycle. Diagnostic messages may remain in the browser's developer console according to browser behavior.

Information transmitted to Discord is subject to Discord's own data retention and deletion practices. QuestFlow cannot access, control, or delete information retained by Discord on a user's behalf.

For information about Discord data retention and deletion, consult [Discord's Privacy Policy](https://discord.com/privacy).

## 8. User Rights and Privacy Choices

You may stop QuestFlow's processing at any time by disabling or uninstalling the Extension through your browser's extension management interface.

Because the QuestFlow maintainer does not receive or retain user information through the Extension, the maintainer generally has no user-data collection to provide, correct, or delete.

This does not affect any privacy rights you may have under applicable laws concerning information processed by Discord or your browser. Requests relating to information held by Discord should be directed to Discord through its available privacy and account-management channels.

If you believe that the QuestFlow maintainer has directly received or retained personal information outside the Extension's normal operation, you may contact the maintainer using the contact information provided below.

## 9. Children's Privacy

QuestFlow is not designed to collect personal information from children. The Extension does not operate a user registration system or request personal information directly from its users.

Any information processed by Discord through its services remains subject to Discord's applicable privacy practices and age-related policies.

## 10. International Data Processing

QuestFlow does not operate infrastructure for receiving, storing, or processing user information on behalf of its maintainer.

However, requests sent to Discord are subject to Discord's own infrastructure, data-processing arrangements, and international data-transfer practices. QuestFlow does not control the locations in which Discord processes or stores information.

For additional information, refer to [Discord's Privacy Policy](https://discord.com/privacy).

## 11. Changes to This Privacy Policy

This Privacy Policy may be revised to reflect changes in QuestFlow's functionality, technical implementation, or applicable privacy requirements.

Any revisions will be published in this document, and the **Last Updated** date will be changed accordingly.

Where required by applicable law, material changes to information-handling practices will be communicated before those changes take effect.

You are encouraged to review this Privacy Policy periodically to remain informed about how QuestFlow handles information.

## 12. Contact Information

For questions, concerns, or inquiries regarding this Privacy Policy or QuestFlow's information-handling practices, contact the project maintainer through the following channel:

**Project:** QuestFlow  
**Repository:** [https://github.com/mitsuki31/QuestFlow](https://github.com/mitsuki31/QuestFlow)

Please do not include passwords, authentication tokens, personal account information, or other sensitive information in publicly accessible GitHub issues.

---

**Summary:** QuestFlow processes quest-related information locally within the user's browser and communicates directly with Discord to perform its intended functionality. The Extension does not operate a remote backend, transmit user information to its maintainer, or use analytics and tracking services. Information transmitted to Discord is subject to Discord's independent privacy practices.
