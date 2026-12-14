import { describe, it, expect } from 'vitest';
import { RateLimiter } from './rateLimiter';

describe('RateLimiter', () => {
  it('lets `max` calls through, then waits for the window to free a slot', async () => {
    let t = 0;
    const sleeps: number[] = [];
    const limiter = new RateLimiter(3, 1000, () => t, async ms => { sleeps.push(ms); t += ms; });

    for (let i = 0; i < 3; i++) await limiter.acquire();
    expect(sleeps).toEqual([]);

    await limiter.acquire();
    expect(sleeps.length).toBe(1);
    expect(t).toBeGreaterThanOrEqual(1000);
  });

  it('never allows more than `max` in any window', async () => {
    let t = 0;
    const granted: number[] = [];
    const limiter = new RateLimiter(2, 100, () => t, async ms => { t += ms; });
    await Promise.all(Array.from({ length: 7 }, () => limiter.acquire().then(() => granted.push(t))));
    for (const g of granted) {
      expect(granted.filter(x => x > g - 100 && x <= g).length).toBeLessThanOrEqual(2);
    }
    expect(granted.length).toBe(7);
  });
});
