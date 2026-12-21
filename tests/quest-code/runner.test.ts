import { test } from "node:test";
import assert from "node:assert";
import {
  QUEST_MAX_STALL_CHECKS,
  QUEST_STALL_NO_PROGRESS_MS,
} from "#/constants";
import { createStallState, recordStallCheck } from "#/content/quest-code/runner";

test("progress change resets stall counter and timer", () => {
  const stall = createStallState(0, 0);

  assert.equal(recordStallCheck(stall, 0, 1_000), false);
  assert.equal(stall.stalledChecks, 1);

  // Progress advances: counters reset.
  assert.equal(recordStallCheck(stall, 5, 2_000), false);
  assert.equal(stall.stalledChecks, 0);
  assert.equal(stall.lastProgress, 5);
  assert.equal(stall.lastProgressAt, 2_000);
});

test("stalls after QUEST_MAX_STALL_CHECKS consecutive no-progress steps", () => {
  const stall = createStallState(0, 0);
  let stalled = false;

  for (let i = 1; i <= QUEST_MAX_STALL_CHECKS; i++) {
    stalled = recordStallCheck(stall, 0, i);
    assert.equal(stalled, i === QUEST_MAX_STALL_CHECKS);
  }
});

test("stalls when no progress for QUEST_STALL_NO_PROGRESS_MS", () => {
  const stall = createStallState(0, 0);

  assert.equal(recordStallCheck(stall, 0, QUEST_STALL_NO_PROGRESS_MS - 1), false);
  assert.equal(recordStallCheck(stall, 0, QUEST_STALL_NO_PROGRESS_MS), true);
});

test("no stall while progress keeps advancing past the time window", () => {
  const stall = createStallState(0, 0);

  for (let i = 1; i <= 20; i++) {
    assert.equal(recordStallCheck(stall, i, i * 10_000), false);
  }
});
