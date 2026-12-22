import { test } from "node:test";
import assert from "node:assert";
import {
  QUEST_HEARTBEAT_INTERVAL,
  QUEST_HEARTBEAT_JITTER,
  QUEST_REQUEST_STAGGER_MS,
  QUEST_VIDEO_INTERVAL_JITTER,
  QUEST_VIDEO_INTERVAL_MIN,
} from "#/constants";

test("QUEST_VIDEO_INTERVAL cadence constants produce 7–9.5 s spacing", () => {
  assert.equal(QUEST_VIDEO_INTERVAL_MIN, 7_000);
  assert.equal(QUEST_VIDEO_INTERVAL_JITTER, 2_500);

  // sleepTime = min + random() * jitter => [7000, 9500) ms
  assert.equal(QUEST_VIDEO_INTERVAL_MIN + QUEST_VIDEO_INTERVAL_JITTER, 9_500);
  assert.ok(QUEST_VIDEO_INTERVAL_MIN > 0);
});

test("heartbeat cadence constants are unchanged (~25–30 s, already consensus)", () => {
  assert.equal(QUEST_HEARTBEAT_INTERVAL, 25_000);
  assert.equal(QUEST_HEARTBEAT_JITTER, 5_000);
});

test("QUEST_REQUEST_STAGGER_MS is 500 ms", () => {
  assert.equal(QUEST_REQUEST_STAGGER_MS, 500);
});
