import { test } from "node:test";
import assert from "node:assert";
import { notifyUI } from "#/shared/messaging";
import { SUPPORTED_TASKS } from "#/constants";
import { makeQuest } from "../helpers/fakes";

const future = new Date(Date.now() + 86_400_000).toISOString();

test("notifyUI falls back to quest id when questName missing", () => {
  const messages: unknown[] = [];
  const scope = globalThis as unknown as { window?: unknown };
  const previous = scope.window;
  scope.window = { postMessage: (message: unknown) => messages.push(message) };

  try {
    notifyUI(
      makeQuest({ id: "no-name", config: { expiresAt: future, messages: {} } }),
      SUPPORTED_TASKS[0],
      0,
      60,
      false,
    );
  } finally {
    if (previous === undefined) delete scope.window;
    else scope.window = previous;
  }

  const [message] = messages as { data: { name: string } }[];
  assert.equal(message?.data.name, "no-name");
});
