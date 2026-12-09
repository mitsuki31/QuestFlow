import { isDiscordSnowflake } from "../shared/account";
import type { WebpackRequire } from "../types";
import { findModule } from "./modules";

interface CurrentUser {
  id?: unknown;
}

interface CurrentUserStore {
  getCurrentUser: () => CurrentUser | null | undefined;
}

export function getCurrentAccountId(
  webpackRequire: WebpackRequire,
): string | null {
  const store = findModule<CurrentUserStore>(
    webpackRequire,
    (value): value is CurrentUserStore =>
      typeof (value as { getCurrentUser?: unknown; } | null)?.getCurrentUser
        === "function",
  );

  if (!store) return null;

  try {
    const userId: unknown = store.getCurrentUser()?.id;
    return isDiscordSnowflake(userId) ? userId : null;
  } catch {
    return null;
  }
}
