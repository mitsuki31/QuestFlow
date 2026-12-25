import { test } from "node:test";
import assert from "node:assert";
import { TaskQueue } from "#/utils/queue";

test("TaskQueue constructor validates concurrency", async () => {
  assert.throws(() => new TaskQueue(0), RangeError);
  assert.throws(() => new TaskQueue(-1), RangeError);
  assert.throws(() => new TaskQueue(1.5), RangeError);
  assert.doesNotThrow(() => new TaskQueue(1));
});

test("TaskQueue respects concurrency cap", async () => {
  const queue = new TaskQueue<number>(3);
  let active = 0;
  let maxActive = 0;

  const controlledGate = new Promise<void>(resolve => {
    (globalThis as { __release?: () => void }).__release = resolve;
  });

  const tasks = Array.from({ length: 10 }, (_, index) =>
    queue.enqueue(async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await controlledGate;
      active--;
      return index;
    }),
  );

  // Fire-and-forget enqueues still run under the concurrency cap.
  for (const promise of tasks) {
    void promise;
  }

  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(maxActive, 3);
  assert.equal(active, 3);

  (globalThis as { __release?: () => void }).__release?.();
  const results = await Promise.all(tasks);
  await queue.awaitDrain();
  assert.deepEqual(results, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(active, 0);
});

test("TaskQueue runs FIFO and awaitDrain settles everything", async () => {
  const queue = new TaskQueue<number>(2);
  const completionOrder: number[] = [];
  const enqueued: Promise<number>[] = [];

  for (let index = 0; index < 5; index++) {
    enqueued.push(
      queue.enqueue(async () => {
        await new Promise(resolve => setTimeout(resolve, 1));
        completionOrder.push(index);
        return index;
      }),
    );
  }

  let drainResolved = false;
  queue.awaitDrain().then(() => {
    drainResolved = true;
  });
  assert.equal(drainResolved, false);

  const results = await Promise.all(enqueued);
  await queue.awaitDrain();
  assert.deepEqual(results, [0, 1, 2, 3, 4]);
  assert.deepEqual(completionOrder, [0, 1, 2, 3, 4]);
  assert.equal(drainResolved, true);
});

test("TaskQueue awaitDrain waits for every task, not the first settle", async () => {
  const queue = new TaskQueue<number>(1);
  const releases: (() => void)[] = [];
  const gates = Array.from({ length: 3 }, () => {
    let release!: () => void;
    const gate = new Promise<void>(resolve => {
      release = resolve;
    });
    releases.push(release);
    return gate;
  });

  for (const gate of gates) {
    void queue.enqueue(async () => {
      await gate;
      return 1;
    });
  }

  let drainResolved = false;
  void queue
    .awaitDrain()
    .then(() => {
      drainResolved = true;
    });

  // Release only the first task: the second is now running, the third pending.
  releases[0]!();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(drainResolved, false, "drain resolved after first settle");

  // Release the second task: the third is still running.
  releases[1]!();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(drainResolved, false, "drain resolved before all tasks settled");

  // Release the last task: queue empty and idle, drain resolves.
  releases[2]!();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(drainResolved, true);
  await queue.awaitDrain();
});

test("TaskQueue rejected task does not hang the queue", async () => {
  const queue = new TaskQueue<number>(2);
  const results: number[] = [];

  enqueueAndCollect(queue, 1, results);
  enqueueAndCollect(queue, 2, results);
  await queue.enqueue(
    async () => {
      throw new Error("task failure");
    },
  ).catch(() => undefined);
  enqueueAndCollect(queue, 3, results);
  enqueueAndCollect(queue, 4, results);

  await queue.awaitDrain();
  assert.deepEqual(results, [1, 2, 3, 4]);
});

test("TaskQueue getters track pending, active, and size", async () => {
  const queue = new TaskQueue<number>(1);
  let gateResolve!: () => void;
  const gate = new Promise<void>(resolve => {
    gateResolve = resolve;
  });

  const running = queue.enqueue(async () => {
    await gate;
    return 1;
  });

  assert.equal(queue.active, 1);
  assert.equal(queue.pending, 0);
  assert.equal(queue.size, 1);

  const queued = queue.enqueue(async () => 2);
  assert.equal(queue.active, 1);
  assert.equal(queue.pending, 1);
  assert.equal(queue.size, 2);

  gateResolve();
  await running;
  await queued;
  await queue.awaitDrain();
  assert.equal(queue.active, 0);
  assert.equal(queue.pending, 0);
  assert.equal(queue.size, 2);
});

async function enqueueAndCollect<T>(
  queue: TaskQueue<T>,
  value: T,
  collected: T[],
): Promise<void> {
  collected.push(await queue.enqueue(async () => value));
}
