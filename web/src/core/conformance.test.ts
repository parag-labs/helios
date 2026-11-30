import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { Deduplicator, RateEstimator, SlidingWindow, TumblingWindow } from "./helios";

const here = dirname(fileURLToPath(import.meta.url));
const v = JSON.parse(readFileSync(resolve(here, "../../../conformance/vectors.json"), "utf-8"));

describe("conformance", () => {
  it("matches vectors", () => {
    const window = v.window_ms;
    const dedup = new Deduplicator(window);
    const tumbling = new TumblingWindow(window);
    const sliding = new SlidingWindow(window);
    const rate = new RateEstimator(window);

    v.stream.forEach((ev: { id: string; t: number; value: number }, i: number) => {
      const accepted = dedup.accept(ev.id, ev.t);
      expect(accepted).toBe(v.dedup_decisions[i] === 1);
      if (accepted) {
        tumbling.add(ev.t, ev.value);
        sliding.add(ev.t, ev.value);
        rate.add(ev.t);
      }
      const sp = v.sliding_series[i];
      expect(sliding.count(ev.t)).toBe(sp.count);
      expect(sliding.sum(ev.t)).toBe(sp.sum);
      expect(rate.perSecMilli(ev.t)).toBe(sp.rate_milli);
    });

    expect(tumbling.closedBuckets(10000)).toEqual(v.tumbling_closed);
  });
});
