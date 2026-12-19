export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogFormat = "json" | "text";

export interface LogEntry {
  readonly timestamp: number;
  readonly level: LogLevel;
  readonly message: string;
  readonly context?: string;
  readonly data?: unknown;
}

export interface LoggerOptions {
  /** Maximum entries kept in memory (oldest dropped when exceeded). */
  readonly maxEntries?: number;
  /** Minimum severity level to record. */
  readonly minLevel?: LogLevel;
  /** Also write entries to console. */
  readonly console?: boolean;
}

const LEVEL_SEVERITY = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3
} as const satisfies Readonly<Record<LogLevel, number>>;

const DEFAULT_MAX_ENTRIES = 1000;
const DEFAULT_MIN_LEVEL: LogLevel = "debug";

/** Formats timestamp to `"dd/mm HH:MM:ss"` */
function formatTime(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function serialize(data: unknown): unknown {
  if (data instanceof Error) {
    return { name: data.name, message: data.message, stack: data.stack };
  }
  return data;
}

function safeJson(data: unknown): string {
  try {
    return JSON.stringify(data);
  } catch {
    return String(data);
  }
}

/**
 * In-memory structured logger shared across QuestFlow execution contexts.
 *
 * Works in MAIN world, ISOLATED world, and service worker (no `window` dependency).
 * Entries are retained in memory so they can be exported (JSON/text) for troubleshooting.
 */
export class QuestLogger {
  private readonly maxEntries: number;
  private readonly minLevel: LogLevel;
  private readonly consoleEnabled: boolean;
  private readonly entries: LogEntry[] = [];

  constructor(options: LoggerOptions = {}) {
    this.maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
    this.minLevel = options.minLevel ?? DEFAULT_MIN_LEVEL;
    this.consoleEnabled = options.console ?? true;
  }

  private shouldRecord(level: LogLevel): boolean {
    return LEVEL_SEVERITY[level] >= LEVEL_SEVERITY[this.minLevel];
  }

  private addEntry(
    level: LogLevel,
    message: string,
    data?: unknown,
    context?: string,
  ): void {
    if (!this.shouldRecord(level)) return;

    const entry: LogEntry = {
      timestamp: Date.now(),
      level,
      message,
      ...(typeof context !== "undefined" ? { context } : {}),
      ...(typeof data !== "undefined" ? { data: serialize(data) } : {}),
    };

    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    }

    if (this.consoleEnabled) {
      const method = entry.level;
      const prefix = context ? `[${context}] ` : "";
      const isTTY = (globalThis.process && process?.stdout?.isTTY) ?? false;
      let msg: string;

      if (isTTY) {
        msg = `\x1b[94m[QuestFlow]\x1b[0m ${prefix}${message}`;
      } else {
        msg = `%c[QuestFlow]%c ${prefix}${message}`;
      }

      (console[method as keyof Console] as (...args: unknown[]) => void)(
        msg,
        ...(isTTY ? [] : ["color: #646cff; font-weight: 600;", ""]),
        ...(typeof data !== "undefined" ? [data] : []),
      );
    }
  }

  debug(message: string, data?: unknown, context?: string): void {
    this.addEntry("debug", message, data, context);
  }

  info(message: string, data?: unknown, context?: string): void {
    this.addEntry("info", message, data, context);
  }

  warn(message: string, data?: unknown, context?: string): void {
    this.addEntry("warn", message, data, context);
  }

  error(message: string, data?: unknown, context?: string): void {
    this.addEntry("error", message, data, context);
  }

  /** Returns a copy of all stored entries (oldest first). */
  getEntries(): readonly LogEntry[] {
    return this.entries.slice();
  }

  /** Copy entries then clear the buffer. */
  drainEntries(): LogEntry[] {
    const entries = this.entries.slice();
    this.entries.length = 0;
    return entries;
  }

  /** Append entries without console echo; respects minLevel and ring-buffer cap. */
  appendEntries(entries: readonly LogEntry[]): void {
    for (const entry of entries) {
      if (!this.shouldRecord(entry.level)) continue;
      this.entries.push(entry);
      if (this.entries.length > this.maxEntries) {
        this.entries.shift();
      }
    }
  }

  /** Clear all stored entries. */
  clear(): void {
    this.entries.length = 0;
  }

  /**
   * Export stored logs as JSON or plain text.
   * Intended for the "Export debug logs" copy button in the panel.
   */
  export(format: LogFormat = "text"): string {
    if (format === "json") {
      return JSON.stringify(this.entries, null, 2);
    }

    const lines = this.entries.map(entry => {
      const time = formatTime(entry.timestamp);
      const context = entry.context ? ` [${entry.context}]` : "";
      const data = typeof entry.data !== "undefined" ? ` ${safeJson(entry.data)}` : "";
      return `${time} ${entry.level.toUpperCase()}${context} ${entry.message}${data}`;
    });
    return lines.join("\n");
  }

  /** Number of entries currently stored. */
  get size(): number {
    return this.entries.length;
  }
}

/** Shared logger instance used across QuestFlow modules. */
export const logger = new QuestLogger({ minLevel: DEFAULT_MIN_LEVEL });
