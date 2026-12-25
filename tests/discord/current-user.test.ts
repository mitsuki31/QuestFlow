import { test } from "node:test";
import assert from "node:assert";
import { getCurrentAccountId } from "#/discord/current-user";
import { logger } from "#/utils";
import { makeWebpackRequire } from "../helpers/fakes";

const SNOWFLAKE = "1234567890123456789";

function userStore(getCurrentUser: () => unknown) {
  return { getCurrentUser, getUser: () => null };
}

test("resolves the account ID via the module 287809 fast path", () => {
  logger.drainEntries();
  const require = makeWebpackRequire({
    287809: userStore(() => ({ id: SNOWFLAKE })),
  });

  assert.equal(getCurrentAccountId(require), SNOWFLAKE);
  assert.ok(
    logger.getEntries().some(e => e.message.includes("module 287809 fast path")),
    "expected the fast-path resolution to be logged",
  );
});

test("falls back to the findModule cache scan and logs the path", () => {
  logger.drainEntries();
  const require = makeWebpackRequire({
    "555": { default: userStore(() => ({ id: SNOWFLAKE })) },
  });

  assert.equal(getCurrentAccountId(require), SNOWFLAKE);
  assert.ok(
    logger.getEntries().some(e => e.message.includes("findModule cache scan")),
    "expected the cache-scan resolution to be logged",
  );
});

test("treats a throwing getCurrentUser as not ready and logs once", () => {
  logger.drainEntries();
  const require = makeWebpackRequire({
    287809: userStore(() => {
      throw new Error("store exploding");
    }),
  });

  // A throw must not kill the probe: both lookups return null instead.
  assert.equal(getCurrentAccountId(require), null);
  assert.equal(getCurrentAccountId(require), null);

  const warns = logger.getEntries().filter(e => e.level === "warn");
  assert.equal(warns.length, 1, "expected exactly one warn for the repeated throw");
});
