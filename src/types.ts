export type NewWindowI = typeof window & {

	$?: Record<string, any> | undefined;
	__QUEST_VERSION?: string | undefined;
	__QUEST_RUNNING?: boolean | undefined;
	webpackChunkdiscord_app?: WebpackChunk | undefined;
};

import type { LogEntry } from "./utils/logger";

export type TaskType = typeof import("./constants").SUPPORTED_TASKS[number];

export type ModuleFilter<T> = (exports: unknown) => exports is T;

export interface DiscordApi {
  post: (options: { url: string; body?: unknown; }) => Promise<DiscordApiResponse>;
}

export interface DiscordApiResponse {
  body?: {
    completed_at?: string | null;
    stream_progress_seconds?: number;
    progress?: Record<string, { value?: number; completed_at?: string | null } | undefined>;
  };
}

export interface QuestScoreI {
	quests: Map<string, QuestI>;
}

export interface QuestStateI {
  quest: QuestI;
  taskType: TaskType;
  applicationId?: string | undefined;
  channelId?: string | undefined;
  secondsNeeded: number;
  currentProgress: number;
  lastResponse?: unknown;
  completed: boolean;
  enrolledAt: number;
  questName: string;
}

export interface QuestTaskApplication {
  id?: string;
  name?: string;
}

export interface QuestTaskConfigEntry {
  type?: string;
  target?: number;
  applications?: QuestTaskApplication[];
  [props: PropertyKey]: unknown;
}

export interface QuestTaskConfig {
  tasks: Partial<Record<TaskType, QuestTaskConfigEntry>>;
  [props: PropertyKey]: unknown;
}

export interface QuestI {
	id: string;
	config: {
		expiresAt: Date | string;
		application?: {
			id?: string;
			name?: string;
		};
		messages: {
			questName: string;
		};
		taskConfig?: QuestTaskConfig;
		taskConfigV2?: QuestTaskConfig;

		[props: PropertyKey]: unknown;
	};
	userStatus?: {
		// We do not know what exactly type for these
		completedAt: Date | string;
		enrolledAt: Date | string;
		progress: Record<string, any>;

		[props: PropertyKey]: unknown;
	}
}


export interface Channel {
  id: string;
}

export interface ChannelStore {
  getSortedPrivateChannels: () => Channel[];
}

export interface GuildVoiceChannel {
  channel: Channel;
}

export interface Guild {
  VOCAL?: GuildVoiceChannel[];
}

export interface GuildChannelStore {
  getAllGuilds: () => Record<string, Guild>;
}

export interface QuestStores {
  questsStore: QuestScoreI;
  channelStore?: ChannelStore | undefined;
  guildChannelStore?: GuildChannelStore | undefined;
  api: DiscordApi;
  accountId?: string | undefined;
}

export interface WebpackRequire {
	/** Discord's webpack require function, used to load a module by ID. */
	(id: string | number): unknown;
	c: Record<string, WebpackModule>;

	[props: PropertyKey]: unknown;
}

export interface WebpackChunk {
	push: (
		chunk: [unknown[], Record<string, unknown>, (require: unknown) => unknown]
	) => WebpackRequire;
	pop: (index?: number | undefined) => unknown;
}

export interface WebpackModule {
  exports?: unknown;
}


// ================================
// QUEST HOME
// ================================

export type SupportedQuestMessage =
  | QuestListMessage
  | QuestUpdateMessage
  | QuestAccountMessage
  | QuestLogMessage;

/**
 * A Discord snowflake (account ID), represented as a string
 * of 17 to 20 decimal digits.
 *
 * @remarks
 * This is a branded type. The `__brand` property is a compile-time
 * marker used to distinguish DiscordSnowflake from ordinary strings.
 * It does not exist at runtime.
 */
export type DiscordSnowflake = `${bigint}` & {
  /** @internal Compile-time-only brand marker. */
  readonly __brand: "DiscordSnowflake";
};

export interface QuestHistoryEntry {
  id: string;
  name: string;
  taskType?: string;
  completedAt: number;
}

export type QuestHistoryStatus = "loading" | "ready" | "unavailable";

export interface ButtonElements {
  button: HTMLButtonElement;
  icon: HTMLSpanElement;
  textLabel: HTMLSpanElement;
  expandButton: HTMLButtonElement;
}

export type ButtonMode = "idle" | "loading" | "success" | "error";

export interface ButtonState {
  mode: ButtonMode;
  message: string;
}

export interface QuestListItem {
  id: string;
  name: string;
  progress: number;
  target: number;
  completed: boolean;
  taskType?: string;
  status?: "queued" | "running" | "completed" | "failed" | "stalled";
}

export type QuestBadgeType = "video" | "play" | "stream" | "activity" | "unknown";

export interface QuestUpdateData {
  id: string;
  name: string;
  progress: number;
  target: number;
  completed: boolean;
  taskType?: string;
  status?: "queued" | "running" | "completed" | "failed" | "stalled";
}

export interface QuestMessage {
  prefix: "DISCORD_QUEST_COMPLETER";
  type: "QUEST_LIST" | "QUEST_UPDATE" | "QUEST_ACCOUNT" | "QUEST_LOG";
  data: unknown;
  accountId?: string | undefined;
}

export interface QuestListMessage extends QuestMessage {
  type: "QUEST_LIST";
  data: QuestListItem[];
}

export interface QuestUpdateMessage extends QuestMessage {
  type: "QUEST_UPDATE";
  data: QuestUpdateData;
}

export interface QuestAccountMessage extends QuestMessage {
  type: "QUEST_ACCOUNT";
  data: { accountId: string | null; };
}

export interface QuestLogMessage extends QuestMessage {
  type: "QUEST_LOG";
  data: LogEntry[];
}
