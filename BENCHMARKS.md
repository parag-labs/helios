# Benchmarks

Measured on this machine, reproducible: `python bench/benchmark.py`.

## Ingestion throughput

One million events through the full pipeline — dedup, tumbling window, sliding window,
rate estimator — in pure Python:

| Metric | Value |
|--------|------:|
| Events | 1,000,000 |
| Time | ~4.0 s |
| Throughput | ~250,000 events/sec |

Every event pays for: a dedup hash-set lookup and window eviction, a tumbling bucket
increment, a sliding-window append plus eviction, and a rate count. All of it is O(1)
amortized — the eviction loops each remove at most as many events as were added, so the
total work is linear in the event count.

This is the pure-Python floor. The compiled ports (Go, Rust) run this several times
faster on the same machine; the point of the number is the *shape* — constant work per
event, so throughput scales linearly and predictably with cores and event rate.

## Where the cost is

The deduplicator is the most expensive primitive: it keeps a hash set of recent event
ids and a queue for eviction, so its memory is proportional to the number of distinct
events in the dedup window. That's the deliberate trade for exactly-once *semantics* on
top of at-least-once delivery — you pay memory for the window to make duplicates free to
reject. The window length bounds that memory; a 60s dedup window at 250k events/sec is
~15M ids, which is the knob you tune against your duplicate-arrival latency.
