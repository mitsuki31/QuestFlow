import { test } from "node:test";
import assert from "node:assert";
import { findModule } from "#/discord/modules";
import { logger } from "#/utils";
import { makeWebpackRequire } from "../helpers/fakes";

function debugEntriesSince(mark: number): Array<{ level: string; message: string }> {
  return logger.getEntries().slice(mark).filter(entry => entry.level === "debug");
}

test("findModule logs module id and export key on candidate match", () => {
  const mark = logger.size;
  const require = makeWebpackRequire({
    "100": { api: { get: () => undefined, post: async () => ({}) } },
  } as Record<string, unknown>);

  const found = findModule(
    require,
    (value): value is Record<string, unknown> =>
      typeof (value as Record<string, unknown> | undefined)?.get === "function",
  );

  assert.ok(found);
  const debug = debugEntriesSince(mark);
  assert.ok(
    debug.some(entry => /module "100": export "api"/.test(entry.message)),
    `expected debug log for module 100 export api, got: ${JSON.stringify(debug)}`,
  );
});

test("findModule logs each successful export only once", () => {
  const require = makeWebpackRequire({
    "200": { api: { get: () => undefined }, other: { get: () => undefined } },
  } as Record<string, unknown>);

  const filter = (
    value: unknown,
  ): value is Record<string, unknown> =>
    typeof (value as Record<string, unknown> | undefined)?.get === "function";

  const mark = logger.size;
  findModule(require, filter);
  const first = logger.getEntries().slice(mark).filter(e => e.level === "debug").length;

  findModule(require, filter);
  const second = logger
    .getEntries()
    .slice(mark + first)
    .filter(e => e.level === "debug").length;

  assert.equal(first, 1, "expected one debug log on first call");
  assert.equal(second, 0, "expected no repeat debug logs on second call");
});

test("findModule returns null and logs no success when nothing matches", () => {
  const mark = logger.size;
  const require = makeWebpackRequire({
    "300": { nope: 1, also: "not-a-module" },
  } as Record<string, unknown>);

  const found = findModule(
    require,
    (value): value is Record<string, unknown> =>
      typeof (value as Record<string, unknown> | undefined)?.get === "function",
  );

  assert.equal(found, null);
  assert.equal(
    logger.getEntries().slice(mark).filter(e => e.level === "debug").length,
    0,
  );
});
