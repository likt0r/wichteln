export type LoginLimiterOptions = {
  perIpLimit: number;
  perIpWindowMs: number;
  globalLimit: number;
  globalWindowMs: number;
  maxEntries: number;
  now?: () => number;
};

type Entry = { count: number; firstAt: number };

export class LoginLimiter {
  private failedByIp = new Map<string, Entry>();
  private global: Entry | null = null;
  private readonly opts: Required<LoginLimiterOptions>;

  constructor(options: LoginLimiterOptions) {
    this.opts = { now: () => Date.now(), ...options };
  }

  private now() {
    return this.opts.now();
  }

  private isExpired(entry: Entry, windowMs: number): boolean {
    return this.now() - entry.firstAt > windowMs;
  }

  private prune() {
    for (const [key, entry] of this.failedByIp) {
      if (this.isExpired(entry, this.opts.perIpWindowMs)) this.failedByIp.delete(key);
    }
    if (this.global && this.isExpired(this.global, this.opts.globalWindowMs)) {
      this.global = null;
    }
    this.evictToCap();
  }

  private evictToCap() {
    while (this.failedByIp.size > this.opts.maxEntries) {
      const oldestKey = this.failedByIp.keys().next().value as string | undefined;
      if (oldestKey === undefined) break;
      this.failedByIp.delete(oldestKey);
    }
  }

  isLocked(ip: string): boolean {
    this.prune();
    if (this.global && this.global.count >= this.opts.globalLimit) return true;
    const entry = this.failedByIp.get(ip);
    if (!entry) return false;
    return entry.count >= this.opts.perIpLimit;
  }

  recordFailure(ip: string): void {
    this.prune();
    const now = this.now();

    const entry = this.failedByIp.get(ip);
    if (!entry || this.isExpired(entry, this.opts.perIpWindowMs)) {
      // delete+set to keep insertion order as "recently written"
      this.failedByIp.delete(ip);
      this.failedByIp.set(ip, { count: 1, firstAt: now });
    } else {
      entry.count++;
      // refresh insertion order
      this.failedByIp.delete(ip);
      this.failedByIp.set(ip, entry);
    }

    if (!this.global || this.isExpired(this.global, this.opts.globalWindowMs)) {
      this.global = { count: 1, firstAt: now };
    } else {
      this.global.count++;
    }

    this.evictToCap();
  }

  resetIp(ip: string): void {
    this.failedByIp.delete(ip);
  }

  // for tests/inspection
  get size(): number {
    return this.failedByIp.size;
  }

  get globalCount(): number {
    this.prune();
    return this.global?.count ?? 0;
  }
}
