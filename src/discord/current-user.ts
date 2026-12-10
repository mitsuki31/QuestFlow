import { isDiscordSnowflake } from "../shared/account";
import type { DiscordSnowflake, WebpackRequire } from "../types";
import { sleep } from "../utils";
import { findModule } from "./modules";

/**
 * Discord has shipped UserStore under this module ID for several years.
 *
 * ID is a fast path, not the only lookup; `findModule` scans all
 * exports when Discord renumbers the module.
 */
const USER_STORE_MODULE_ID = "287809";
const ACCOUNT_ID_WAIT_TIMEOUT_MS = 10_000;
const ACCOUNT_ID_WAIT_INTERVAL_MS = 250;

interface CurrentUser {
  id?: unknown;
}

export interface CurrentUserStore {
  getCurrentUser: () => CurrentUser | null | undefined;
  getUser: (id: unknown) => unknown;
}

interface AccountLookupOptions {
  /** Suppress the warning while a caller is polling for the store. */
  quiet?: boolean;
}

function isUserStore(value: unknown): value is CurrentUserStore {
  const store = value as CurrentUserStore | null;
  return (
    store != null
    && typeof store.getCurrentUser === "function"
    && typeof store.getUser === "function"
  );
}

function findUserStoreInExports(exports: unknown): CurrentUserStore | null {
  if (isUserStore(exports)) return exports;

  if (
    !exports
    || (typeof exports !== "object" && typeof exports !== "function")
  ) {
    return null;
  }

  for (const key of Object.getOwnPropertyNames(exports)) {
    try {
      const candidate = (exports as Record<string, unknown>)[key];
      if (isUserStore(candidate)) return candidate;
    } catch {
      // Some export getters throw while their module is initializing.
    }
  }

  return null;
}

function findUserStore(
  webpackRequire: WebpackRequire,
): CurrentUserStore | null {
  // Discord has shipped UserStore under module 287809 for several years.
  // Requiring it directly executes the store immediately instead of waiting
  // for the rest of the client to load it (BetterDiscord uses the same fast
  // path: firstId: 287809). Cache scan below is the fallback if Discord
  // renumbers the module.
  try {
    if (typeof webpackRequire === "function") {
      const loaded = webpackRequire(USER_STORE_MODULE_ID);
      const found = findUserStoreInExports(loaded);
      if (found) return found;
    }
  } catch {
    // The module may not be registered yet; fall back to the cache scan.
  }

  const cached = findModule(webpackRequire, isUserStore);
  return cached;
}

function describeStoreLookup(webpackRequire: WebpackRequire): string {
  try {
    const moduleCount = Object.keys(webpackRequire.c).length;
    const module = webpackRequire.c[USER_STORE_MODULE_ID];

    if (!module) {
      return `${moduleCount} modules; UserStore module ${USER_STORE_MODULE_ID} is not cached`;
    }

    const exports = module.exports;
    const keys = exports
      && (typeof exports === "object" || typeof exports === "function")
      ? Object.getOwnPropertyNames(exports).join(", ")
      : typeof exports;

    return `${moduleCount} modules; UserStore module ${USER_STORE_MODULE_ID} exports [${keys}]`;
  } catch {
    return "lookup diagnostics unavailable";
  }
}

export function getCurrentAccountId(
  webpackRequire: WebpackRequire,
  options: AccountLookupOptions = {},
): DiscordSnowflake | null {
  try {
    const store = findUserStore(webpackRequire);

    if (!store) {
      if (!options.quiet) {
        console.warn(
          `[QuestFlow] Discord UserStore module was not found (${describeStoreLookup(webpackRequire)}).`,
        );
      }
      return null;
    }

    const userId: unknown = store.getCurrentUser()?.id;

    if (!isDiscordSnowflake(userId)) {
      if (!options.quiet) {
        console.warn("[QuestFlow] Discord account ID was not available.");
      }
      return null;
    }

    return userId;
  } catch (error) {
    if (!options.quiet) {
      console.warn("[QuestFlow] Failed to resolve Discord account ID.", error);
    }
    return null;
  }
}

/**
 * Waits briefly for Discord to finish initializing `UserStore`. The account
 * probe runs as soon as the webpack runtime exists, which can be before the
 * store module has been executed.
 */
export async function waitForCurrentAccountId(
  webpackRequire: WebpackRequire,
  timeoutMs = ACCOUNT_ID_WAIT_TIMEOUT_MS,
): Promise<DiscordSnowflake | null> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const accountId = getCurrentAccountId(webpackRequire, { quiet: true });
    if (accountId) return accountId;

    await sleep(ACCOUNT_ID_WAIT_INTERVAL_MS);
  }

  // Log the final reason once, after polling is exhausted.
  return getCurrentAccountId(webpackRequire);
}
