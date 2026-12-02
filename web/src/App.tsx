import { useEffect, useRef, useState } from "react";
import { RateEstimator, SlidingWindow, TumblingWindow } from "./core/helios";

const WINDOW_MS = 5000;
const TUMBLE_MS = 2000;

export function App() {
  const [rps, setRps] = useState(0);
  const [users, setUsers] = useState(0);
  const [revenue, setRevenue] = useState(0);
  const [buckets, setBuckets] = useState<{ bucket: number; total: number }[]>([]);
  const [targetRate, setTargetRate] = useState(40);
  const [history, setHistory] = useState<number[]>([]);

  // Live simulation clock, in ms. Advances in real time.
  const state = useRef({
    now: 0,
    rate: new RateEstimator(WINDOW_MS),
    unique: new SlidingWindow(WINDOW_MS),
    seenUsers: new Map<string, number>(),
    rev: new TumblingWindow(TUMBLE_MS),
    revSliding: new SlidingWindow(WINDOW_MS),
    userCounter: 0,
  });

  useEffect(() => {
    const tickMs = 100;
    const id = setInterval(() => {
      const s = state.current;
      s.now += tickMs;
      // Emit ~ targetRate events/sec, so per tick: targetRate * tickMs/1000.
      const n = Math.round((targetRate * tickMs) / 1000);
      for (let i = 0; i < n; i++) {
        s.rate.add(s.now);
        // ~30 distinct users cycling, so unique-in-window is meaningful.
        const user = `u${s.userCounter++ % 30}`;
        if (!s.seenUsers.has(user)) {
          s.unique.add(s.now, 1);
          s.seenUsers.set(user, s.now);
        }
        const amount = 1 + (s.userCounter % 5);
        s.rev.add(s.now, amount);
        s.revSliding.add(s.now, amount);
      }
      // Prune the seen-users map to the window so uniques are a true sliding set.
      for (const [u, t] of s.seenUsers) if (t <= s.now - WINDOW_MS) s.seenUsers.delete(u);

      setRps(Math.round(s.rate.perSecMilli(s.now) / 1000));
      setUsers(s.unique.count(s.now));
      setRevenue(s.revSliding.sum(s.now));
      setBuckets(s.rev.closedBuckets(s.now).slice(-8));
      setHistory((h) => [...h.slice(-59), Math.round(s.rate.perSecMilli(s.now) / 1000)]);
    }, tickMs);
    return () => clearInterval(id);
  }, [targetRate]);

  const maxBucket = Math.max(1, ...buckets.map((b) => b.total));
  const maxHist = Math.max(1, ...history);

  return (
    <div className="app">
      <header>
        <div className="brand"><span className="dot" /> Helios</div>
        <h1>Real-time analytics wall</h1>
        <p className="lede">
          A simulated event firehose runs live through the same windowed aggregators the
          six language ports share — events/sec over a {WINDOW_MS / 1000}s sliding
          window, unique users, rolling revenue, and closed {TUMBLE_MS / 1000}s tumbling
          buckets. Drag the rate and watch it react.
        </p>
      </header>

      <div className="rate-control">
        <label>Target load: <b>{targetRate}</b> events/sec</label>
        <input type="range" min={0} max={200} value={targetRate} onChange={(e) => setTargetRate(+e.target.value)} />
      </div>

      <div className="metrics">
        <div className="metric">
          <div className="m-value">{rps.toLocaleString()}</div>
          <div className="m-label">events / sec</div>
        </div>
        <div className="metric">
          <div className="m-value">{users}</div>
          <div className="m-label">unique users ({WINDOW_MS / 1000}s)</div>
        </div>
        <div className="metric">
          <div className="m-value">${revenue.toLocaleString()}</div>
          <div className="m-label">revenue ({WINDOW_MS / 1000}s)</div>
        </div>
      </div>

      <div className="chart">
        <div className="chart-title">events/sec — last 6 seconds</div>
        <div className="spark">
          {history.map((h, i) => (
            <div key={i} className="spark-bar" style={{ height: `${(h / maxHist) * 100}%` }} />
          ))}
        </div>
      </div>

      <div className="chart">
        <div className="chart-title">closed revenue buckets ({TUMBLE_MS / 1000}s tumbling)</div>
        <div className="buckets">
          {buckets.length === 0 && <div className="muted">accumulating…</div>}
          {buckets.map((b) => (
            <div key={b.bucket} className="bucket">
              <div className="bucket-bar" style={{ height: `${(b.total / maxBucket) * 100}%` }} />
              <div className="bucket-val">${b.total}</div>
            </div>
          ))}
        </div>
      </div>

      <footer>
        <span>Same aggregation core in Python · Go · Rust · C# · Java · TypeScript — numbers are identical across all six.</span>
        <a href="https://github.com/parag-labs/helios">Source →</a>
      </footer>
    </div>
  );
}
