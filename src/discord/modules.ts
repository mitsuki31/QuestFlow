import type { ModuleFilter, WebpackRequire } from "../types";
import { logger } from "../utils";

const warnedLookupFailures = new Set<string>();
const loggedLookupSuccesses = new Set<string>();

function warnLookupFailure(message: string, error: unknown): void {
  if (warnedLookupFailures.has(message)) return;

  warnedLookupFailures.add(message);
  logger.warn(message, error);
}

export function findModule<T>(
  webpackRequire: WebpackRequire,
  filter: ModuleFilter<T>,
): T | null {
  for (const [moduleId, module] of Object.entries(webpackRequire.c)) {
    let exports: unknown;

    try {
      exports = module.exports;
    } catch (error) {
      warnLookupFailure(
        `Unable to read exports of Discord module ${moduleId}.`,
        error,
      );
      continue;
    }

    if (
      !exports
      || (typeof exports !== "object" && typeof exports !== "function")
    ) {
      continue;
    }

    const record = exports as Record<string, unknown>;

    let keys: string[];

    try {
      keys = Object.getOwnPropertyNames(record);
    } catch (error) {
      warnLookupFailure(
        `Unable to list exports of Discord module ${moduleId}.`,
        error,
      );
      continue;
    }

    // Discord's webpack export suffixes vary by module and client version.
    // Scan every export, including non-enumerable ES module keys, rather
    // than relying on a fixed list of suffixes.
    for (const key of keys) {
      let candidate: unknown;

      try {
        candidate = record[key];
      } catch (error) {
        warnLookupFailure(
          `Unable to read export ${key} of Discord module ${moduleId}.`,
          error,
        );
        continue;
      }

      try {
        if (filter(candidate)) {
          const successKey = `${moduleId}:${key}`;
          if (!loggedLookupSuccesses.has(successKey)) {
            loggedLookupSuccesses.add(successKey);
            logger.debug(
              `Discord module "${moduleId}": export "${key}" matched shape filter.`,
            );
          }
          return candidate;
        }
      } catch (error) {
        warnLookupFailure(
          `Module filter failed for export ${key} of Discord module ${moduleId}.`,
          error,
        );
      }
    }

    try {
      if (filter(exports)) {
        return exports;
      }
    } catch (error) {
      warnLookupFailure(
        `Module filter failed for Discord module ${moduleId} root.`,
        error,
      );
    }
  }

  return null;
}
