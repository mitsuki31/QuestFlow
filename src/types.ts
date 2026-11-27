export type NewWindowI = typeof window & {
	$?: Record<string, any> | undefined;
	__QUEST_VERSION?: string | undefined;
	__QUEST_RUNNING?: boolean | undefined;
	webpackChunkdiscord_app?: WebpackChunk | undefined;
};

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
}

export interface WebpackRequire {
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
  | QuestUpdateMessage;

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
}

export type QuestBadgeType = "video" | "play" | "stream" | "activity" | "unknown";

export interface QuestUpdateData {
  id: string;
  name: string;
  progress: number;
  target: number;
  completed: boolean;
  taskType?: string;
}

export interface QuestMessage {
  prefix: "DISCORD_QUEST_COMPLETER";
  type: "QUEST_LIST" | "QUEST_UPDATE";
  data: unknown;
}

export interface QuestListMessage extends QuestMessage {
  type: "QUEST_LIST";
  data: QuestListItem[];
}

export interface QuestUpdateMessage extends QuestMessage {
  type: "QUEST_UPDATE";
  data: QuestUpdateData;
}
