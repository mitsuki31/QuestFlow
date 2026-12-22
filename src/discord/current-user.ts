import { isDiscordSnowflake } from "../shared/account";
import type { DiscordSnowflake, WebpackRequire } from "../types";
import { logger, sleep } from "../utils";
import { findModule } from "./modules";

/**
 * Discord has shipped UserStore under this module ID for several years.
 *
 * ID is a fast path, not the only lookup; `findModule` scans all
 * exports when Discord renumbers the module.
 */
const USER_STORE_MODULE_ID = "287809";
const ACCOUNT_ID_MAX_ATTEMPTS = 10;
const ACCOUNT_ID_RETRY_DELAY_MS = 3_000;

interface CurrentUser {
  id?: unknown;
}

export interface CurrentUserStore {
  getCurrentUser: () => CurrentUser | null | undefined;
  getUser: (id: unknown) => unknown;
}

/** A UserStore plus which lookup path matched it. */
interface UserStoreLookup {
  store: CurrentUserStore;
  path: "module 287809 fast path" | "findModule cache scan";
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
): UserStoreLookup | null {
  // Discord has shipped UserStore under module 287809 for several years.
  // Requiring it directly executes the store immediately instead of waiting
  // for the rest of the client to load it (BetterDiscord uses the same fast
  // path: firstId: 287809). Cache scan below is the fallback if Discord
  // renumbers the module.
  try {
    if (typeof webpackRequire === "function") {
      const loaded = webpackRequire(USER_STORE_MODULE_ID);
      const found = findUserStoreInExports(loaded);
      if (found) return { store: found, path: "module 287809 fast path" };
    }
  } catch {
    // The module may not be registered yet; fall back to the cache scan.
  }

  const cached = findModule(webpackRequire, isUserStore);
  return cached ? { store: cached, path: "findModule cache scan" } : null;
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

/** Store-method throws logged once per message so polling stays quiet. */
const warnedStoreThrows = new Set<string>();

function warnStoreThrowOnce(message: string, error: unknown): void {
  if (warnedStoreThrows.has(message)) return;
  warnedStoreThrows.add(message);
  logger.warn(message, error);
}

export function getCurrentAccountId(
  webpackRequire: WebpackRequire,
  options: AccountLookupOptions = {},
): DiscordSnowflake | null {
  try {
    const lookup = findUserStore(webpackRequire);

    if (!lookup) {
      if (!options.quiet) {
        logger.warn(
          `Discord UserStore module was not found (${describeStoreLookup(webpackRequire)}).`,
        );
      }
      return null;
    }

    const { store, path } = lookup;

    // A throw from a store method means "not ready yet", not fatal: treat it
    // as not-ready and let the caller keep polling.
    let userId: unknown;
    try {
      userId = store.getCurrentUser()?.id;
    } catch (error) {
      warnStoreThrowOnce(
        "Discord UserStore.getCurrentUser() threw; account ID not resolved yet.",
        error,
      );
      return null;
    }

    if (!isDiscordSnowflake(userId)) {
      if (!options.quiet) {
        logger.warn("Discord account ID was not available.");
      }
      return null;
    }

    logger.debug(`Resolved Discord account ID via ${path}.`);
    return userId;
  } catch (error) {
    if (!options.quiet) {
      logger.warn("Failed to resolve Discord account ID.", error);
    }
    return null;
  }
}

/**
 * Polls for Discord's `UserStore` until it resolves an account ID or the
 * attempt budget is exhausted. Polling is quiet; a final non-quiet lookup
 * logs the reason once after exhaustion.
 *
 * 10 attempts x 3 s = ~30 s worst case.
 */
export async function waitForCurrentAccountId(
  webpackRequire: WebpackRequire,
): Promise<DiscordSnowflake | null> {
  for (let attempt = 0; attempt < ACCOUNT_ID_MAX_ATTEMPTS; attempt++) {
    const accountId = getCurrentAccountId(webpackRequire, { quiet: true });
    if (accountId) return accountId;
    await sleep(ACCOUNT_ID_RETRY_DELAY_MS);
  }

  // Log the final reason once, after polling is exhausted.
  return getCurrentAccountId(webpackRequire);
}
