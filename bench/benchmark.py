"""Benchmark Helios: ingestion throughput through the aggregation pipeline. Measured on
this machine, reproducible: python bench/benchmark.py"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python" / "src"))

from helios import Deduplicator, RateEstimator, SlidingWindow, TumblingWindow

RESULTS = ROOT / "bench" / "results"
RESULTS.mkdir(exist_ok=True)

N = 1_000_000


def ingest_throughput() -> dict:
    dedup = Deduplicator(60_000)
    tumbling = TumblingWindow(1_000)
    sliding = SlidingWindow(60_000)
    rate = RateEstimator(1_000)

    start = time.perf_counter()
    t = 0
    for i in range(N):
        eid = f"e{i}"  # all unique here; dedup pays its lookup cost
        if dedup.accept(eid, t):
            tumbling.add(t, 1)
            sliding.add(t, 1)
            rate.add(t)
        if i % 5 == 0:
            t += 1
    elapsed = time.perf_counter() - start
    return {
        "events": N,
        "seconds": round(elapsed, 3),
        "events_per_sec": int(N / elapsed),
    }


def main() -> None:
    summary = {"ingest": ingest_throughput()}
    (RESULTS / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
