import { test } from "node:test";
import assert from "node:assert";
import {
  questUrl,
  sleep,
  withRetry,
} from "#/utils/index";
import { isDiscordSnowflake } from "#/shared/account";

test("withRetry returns the first non-nullish result", async () => {
  const calls: number[] = [];
  const result = await withRetry(() => {
    calls.push(calls.length);
    return calls.length === 1 ? null : "found";
  }, { baseDelay: 1 });

  assert.equal(result, "found");
  assert.deepEqual(calls, [0, 1]);
});

test("withRetry retries null/undefined until exhausted", async () => {
  const calls: number[] = [];
  await assert.rejects(
    async () =>
      withRetry(() => {
        calls.push(calls.length);
        return null;
      }, { maxAttempts: 2, baseDelay: 1 }),
    /attempt 2\/2/,
  );
  assert.deepEqual(calls, [0, 1]);
});

test("withRetry validates maxAttempts", async () => {
  await assert.rejects(
    async () => withRetry(() => null, { maxAttempts: 0 }),
    RangeError,
  );
  await assert.rejects(
    async () => withRetry(() => null, { maxAttempts: NaN }),
    RangeError,
  );
});

test("sleep resolves after the delay", async () => {
  const start = Date.now();
  await sleep(5);
  assert.ok(Date.now() - start >= 4);
});

test("isDiscordSnowflake validates digit length and type", () => {
  assert.equal(isDiscordSnowflake("1000000000000000001"), true);
  assert.equal(isDiscordSnowflake("99999999999999999999"), true);
  assert.equal(isDiscordSnowflake(""), false);
  assert.equal(isDiscordSnowflake("1000000000000000"), false); // 16 digits
  assert.equal(isDiscordSnowflake("100000000000000000000"), false); // 21 digits
  assert.equal(isDiscordSnowflake(123n as unknown as string), false);
  assert.equal(isDiscordSnowflake(null), false);
  assert.equal(isDiscordSnowflake(12345), false);
  assert.equal(isDiscordSnowflake("abc100000000000000001"), false);
});

test("isDiscordSnowflake throws in throws mode", () => {
  assert.throws(() => isDiscordSnowflake(null, true), TypeError);
  assert.throws(() => isDiscordSnowflake("too-short", true), Error);
});

test("questUrl interpolates both supported types", () => {
  assert.equal(questUrl("video_progress", "123"), "/quests/123/video-progress");
  assert.equal(questUrl("heartbeat", "123"), "/quests/123/heartbeat");
});

test("questUrl throws for unknown type", () => {
  assert.throws(
    () => questUrl("bogus" as unknown as never, "123"),
    Error,
  );
});
