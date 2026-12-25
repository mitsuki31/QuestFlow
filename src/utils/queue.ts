type Task<T> = () => Promise<T>;

/**
 * FIFO task queue with a concurrency cap.
 *
 * Pure stdlib — no `window`/`document`/`navigator`, safe in any JS realm.
 */
export class TaskQueue<T> {
  private readonly concurrency: number;
  private readonly queue: (() => Promise<unknown>)[] = [];
  private running = 0;
  private resolved = 0;
  private waiters: (() => void)[] = [];

  constructor(concurrency: number) {
    if (!Number.isInteger(concurrency) || concurrency < 1) {
      throw new RangeError(`concurrency must be a positive integer (got ${concurrency})`);
    }
    this.concurrency = concurrency;
  }

  /** Number of tasks waiting to start. */
  public get pending(): number {
    return this.queue.length;
  }

  /** Number of tasks currently running. */
  public get active(): number {
    return this.running;
  }

  /** Total tasks enqueued so far. */
  public get size(): number {
    return this.resolved + this.running + this.queue.length;
  }

  /** Enqueue a task. Resolves when the task completes. */
  public enqueue(task: Task<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.queue.push(() => task().then(resolve, reject));
      this.drain();
    });
  }

  private settle(): void {
    this.running--;
    this.resolved++;
    // Waiters are notified by drain() once the queue is empty and idle,
    // not on every settle — otherwise awaitDrain() resolves after the
    // first task completes while others are still running.
    this.drain();
  }

  private drain(): void {
    while (this.running < this.concurrency && this.queue.length > 0) {
      const task = this.queue.shift()!;
      this.running++;
      void task().then(
        () => this.settle(),
        () => this.settle(),
      );
    }
    if (this.queue.length === 0 && this.running === 0) {
      this.notifyWaiters();
    }
  }

  private notifyWaiters(): void {
    const waiters = this.waiters.splice(0);
    for (const waiter of waiters) waiter();
  }

  /** Resolves once all queued and running tasks have settled. */
  public awaitDrain(): Promise<void> {
    if (this.queue.length === 0 && this.running === 0) return Promise.resolve();
    return new Promise<void>(resolve => {
      this.waiters.push(resolve);
    });
  }
}
