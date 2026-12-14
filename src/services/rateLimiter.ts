/**
 * Sliding-window rate limiter: at most `max` calls in any `windowMs`.
 * `acquire()` resolves when a call may proceed. Time and sleep are injectable for tests.
 */
export class RateLimiter {
  private stamps: number[] = [];
  private readonly max: number;
  private readonly windowMs: number;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private chain: Promise<void> = Promise.resolve();

  constructor(
    max: number,
    windowMs: number,
    now: () => number = () => Date.now(),
    sleep: (ms: number) => Promise<void> = ms => new Promise(r => setTimeout(r, ms)),
  ) {
    this.max = max;
    this.windowMs = windowMs;
    this.now = now;
    this.sleep = sleep;
  }

  /** Wait for a slot. Calls are granted in the order they asked. */
  acquire(): Promise<void> {
    const next = this.chain.then(() => this.waitForSlot());
    this.chain = next.catch(() => undefined);
    return next;
  }

  private async waitForSlot(): Promise<void> {
    for (;;) {
      const t = this.now();
      this.stamps = this.stamps.filter(s => t - s < this.windowMs);
      if (this.stamps.length < this.max) {
        this.stamps.push(t);
        return;
      }
      const wait = this.windowMs - (t - this.stamps[0]) + 5;
      await this.sleep(wait);
    }
  }
}
