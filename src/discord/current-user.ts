import { isDiscordSnowflake } from "../shared/account";
import type { DiscordSnowflake, WebpackRequire } from "../types";
import { findModule } from "./modules";

interface CurrentUser {
  id?: unknown;
}

export interface CurrentUserStore {
  getCurrentUser: () => CurrentUser | null | undefined;
}

export function getCurrentAccountId(
  webpackRequire: WebpackRequire,
): DiscordSnowflake | null {
  try {
    const store = findModule<CurrentUserStore>(
      webpackRequire,
      (value): value is CurrentUserStore => (
        typeof (value as CurrentUserStore | null)?.getCurrentUser
          === "function"
      ),
    );

    if (!store) return null;

    const userId: unknown = store.getCurrentUser()?.id;
    return isDiscordSnowflake(userId) ? userId : null;
  } catch {
    return null;
  }
}
