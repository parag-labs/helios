// Helios: real-time event analytics primitives — deduplication, tumbling windows,
// sliding windows, and a rate estimator. Integer arithmetic over ms timestamps so every
// language port agrees byte-for-byte (see conformance/).

export class Deduplicator {
  private seen = new Map<string, number>();
  private order: [number, string][] = [];
  constructor(private windowMs: number) {
    if (windowMs < 1) throw new Error("windowMs must be at least 1");
  }
  accept(eventId: string, nowMs: number): boolean {
    this.evict(nowMs);
    if (this.seen.has(eventId)) return false;
    this.seen.set(eventId, nowMs);
    this.order.push([nowMs, eventId]);
    return true;
  }
  private evict(nowMs: number): void {
    const cutoff = nowMs - this.windowMs;
    let i = 0;
    while (i < this.order.length && this.order[i][0] <= cutoff) {
      const id = this.order[i][1];
      if ((this.seen.get(id) ?? Infinity) <= cutoff) this.seen.delete(id);
      i++;
    }
    if (i > 0) this.order = this.order.slice(i);
  }
}

export interface Bucket {
  bucket: number;
  total: number;
}

export class TumblingWindow {
  private buckets = new Map<number, number>();
  constructor(private windowMs: number) {
    if (windowMs < 1) throw new Error("windowMs must be at least 1");
  }
  add(nowMs: number, value: number): number {
    const b = Math.floor(nowMs / this.windowMs);
    const v = (this.buckets.get(b) ?? 0) + value;
    this.buckets.set(b, v);
    return v;
  }
  bucketTotal(nowMs: number): number {
    return this.buckets.get(Math.floor(nowMs / this.windowMs)) ?? 0;
  }
  closedBuckets(nowMs: number): Bucket[] {
    const current = Math.floor(nowMs / this.windowMs);
    return [...this.buckets.entries()]
      .filter(([b]) => b < current)
      .map(([bucket, total]) => ({ bucket, total }))
      .sort((a, b) => a.bucket - b.bucket);
  }
}

export class SlidingWindow {
  private events: [number, number][] = [];
  private total = 0;
  constructor(private windowMs: number) {
    if (windowMs < 1) throw new Error("windowMs must be at least 1");
  }
  add(nowMs: number, value: number): void {
    this.events.push([nowMs, value]);
    this.total += value;
    this.evict(nowMs);
  }
  private evict(nowMs: number): void {
    const cutoff = nowMs - this.windowMs;
    let i = 0;
    while (i < this.events.length && this.events[i][0] <= cutoff) {
      this.total -= this.events[i][1];
      i++;
    }
    if (i > 0) this.events = this.events.slice(i);
  }
  count(nowMs: number): number {
    this.evict(nowMs);
    return this.events.length;
  }
  sum(nowMs: number): number {
    this.evict(nowMs);
    return this.total;
  }
}

export class RateEstimator {
  private window: SlidingWindow;
  constructor(private windowMs: number) {
    this.window = new SlidingWindow(windowMs);
  }
  add(nowMs: number): void {
    this.window.add(nowMs, 1);
  }
  perSecMilli(nowMs: number): number {
    return Math.floor((this.window.count(nowMs) * 1000 * 1000) / this.windowMs);
  }
}
