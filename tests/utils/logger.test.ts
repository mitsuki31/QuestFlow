import { test } from "node:test";
import assert from "node:assert";
import { QuestLogger } from "#/utils/logger";

test("constructed logger is silent with console disabled", () => {
  const logger = new QuestLogger({ console: false, maxEntries: 5 });
  logger.debug("no console");
  assert.equal(logger.size, 1);
});

test("ring buffer drops oldest entries when cap exceeded", () => {
  const logger = new QuestLogger({ console: false, maxEntries: 5 });
  for (let i = 1; i <= 7; i++) logger.info(`msg${i}`);
  assert.equal(logger.size, 5);
  const messages = logger.getEntries().map(e => e.message);
  assert.deepEqual(messages, ["msg3", "msg4", "msg5", "msg6", "msg7"]);
});

test("minLevel filtering drops debug and info", () => {
  const logger = new QuestLogger({ console: false, minLevel: "warn" });
  logger.debug("skip");
  logger.info("skip");
  logger.warn("keep");
  logger.error("keep");
  assert.deepEqual(logger.getEntries().map(e => e.level), ["warn", "error"]);
});

test("drainEntries copies then clears", () => {
  const logger = new QuestLogger({ console: false });
  logger.info("one");
  logger.warn("two");
  const drained = logger.drainEntries();
  assert.deepEqual(drained.map(e => e.message), ["one", "two"]);
  assert.equal(logger.size, 0);
  assert.deepEqual(logger.getEntries(), []);
});

test("appendEntries respects minLevel and cap without console echo", () => {
  const logger = new QuestLogger({ console: false, minLevel: "warn", maxEntries: 2 });
  const now = Date.now();
  logger.appendEntries([
    { timestamp: now, level: "debug", message: "skip" },
    { timestamp: now, level: "warn", message: "keep1" },
    { timestamp: now, level: "error", message: "keep2" },
  ]);
  assert.deepEqual(logger.getEntries().map(e => e.message), ["keep1", "keep2"]);
});

test("export json is parseable", () => {
  const logger = new QuestLogger({ console: false });
  logger.info("export me");
  const parsed = JSON.parse(logger.export("json"));
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].message, "export me");
});

test("export text contains timestamp format and level labels", () => {
  const logger = new QuestLogger({ console: false });
  logger.warn("warning text");
  const text = logger.export("text");
  assert.match(text, /\d{2}\/\d{2} \d{2}:\d{2}:\d{2} WARN warning text/);
});

test("error serializes Error data", () => {
  const logger = new QuestLogger({ console: false });
  const error = new Error("boom");
  logger.error("x", error);
  const data = logger.getEntries()[0]!.data;
  assert.equal((data as { name: string; message: string; stack?: string }).name, "Error");
  assert.equal((data as { message: string }).message, "boom");
  assert.ok(typeof (data as { stack?: string }).stack === "string" && (data as { stack?: string }).stack!.includes("boom"));
});
