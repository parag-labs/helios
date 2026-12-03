# ADR-001: Deduplicate for exactly-once semantics, not exactly-once delivery

Status: accepted
Author: Parag Sawant

## Context

Events arrive over an at-least-once transport: the same event can be delivered more than
once (a consumer restarts and reprocesses, a producer retries after a timeout). If the
analytics pipeline counts each delivery, a single checkout that gets delivered twice
shows as two checkouts and double the revenue. That's a correctness bug, not a rounding
error.

Exactly-once *delivery* is not something a message transport can actually provide. So
the pipeline has to tolerate duplicates and make them harmless.

## Decision

Deduplicate by **event id within a bounded time window** at the ingestion boundary. An
event whose id was already seen in the trailing window is dropped before it reaches any
aggregator.

## Why

- **It's the honest guarantee.** "Exactly-once semantics on at-least-once delivery" is
  what real streaming systems (Kafka Streams, Flink) actually offer, and dedup-by-id is
  the mechanism. We don't pretend the transport is exactly-once; we make duplicates a
  no-op.
- **Bounded memory.** Keeping *all* seen ids forever is unbounded. A window bounds it:
  ids older than the window age out, because a duplicate can't plausibly arrive later
  than the window. Memory is proportional to distinct events *in the window*, which is a
  tunable knob.
- **It's the right place.** Deduplicating once at ingestion means every downstream
  aggregator (tumbling, sliding, rate) is automatically correct — they never see the
  duplicate. Deduplicating inside each aggregator would repeat the work and risk them
  disagreeing.

## Trade-offs

- **The window bounds correctness.** If a duplicate arrives *later* than the dedup
  window, it's counted. So the window must be sized to the worst-case duplicate delay
  (consumer restart time, retry backoff). Too short risks double-counts; too long costs
  memory. Sized deliberately, not guessed.
- **Memory for the id set.** A 60s window at 250k events/sec is ~15M ids. That's the
  price of free duplicate rejection, and it's bounded and predictable.
- **Ids must be stable.** The producer has to stamp a stable event id (not re-generate
  one on retry), or dedup can't recognize the duplicate. That's a contract on the
  producer, called out explicitly.

## Consequences

Every aggregator downstream can assume it sees each event at most once, which is what
makes the tumbling and sliding rollups trustworthy. The dedup window becomes a
first-class operational parameter, tuned against the transport's duplicate-latency
profile.
