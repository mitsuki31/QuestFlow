import type { DiscordSnowflake } from "../types";

const DISCORD_SNOWFLAKE_PATTERN = /^\d{17,20}$/;

/**
 * Checks whether a value is a valid Discord snowflake.
 *
 * A Discord snowflake is a string consisting of 17 to 20 decimal digits.
 *
 * @param value - The value to validate.
 * @param throws - Whether to throw an error when validation fails.
 *
 * @returns `true` if the value is a valid Discord snowflake; otherwise, `false`.
 */
export function isDiscordSnowflake(
  value: unknown,
  throws = false,
): value is DiscordSnowflake {
  if (typeof value !== "string") {
    if (throws) throw new TypeError(
      `Invalid type for Discord snowflake: expected string, received ${typeof value}`,
    );
    return false;
  }

  if (!DISCORD_SNOWFLAKE_PATTERN.test(value)) {
    if (throws) throw new Error(`Invalid Discord snowflake: ${value}`);
    return false;
  }

  return true;
}
