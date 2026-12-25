---
name: backend-performance
description: Measure and fix slow or resource-hungry backend code in apps/backend. Use for API latency, slow endpoints, event loop blocking, high CPU, memory leaks, connection pool exhaustion, cache design and stampedes, throughput, load and capacity questions, and any claim that something is faster. Not for web page speed or Flutter.
---

# Backend performance

Measure, find the limit, change one thing, measure again. Without a measurement say "likely", never "faster" or "optimized".

**Asked only for a diagnosis?** Read the code, rank the likely causes, and give the measurement that would confirm each. Say that nothing was measured.

## 1. State the question

Which operation, for whom, how slow, how often, and what would be good enough? Take the target from the person or an existing objective. If there is none, propose one and label it a proposal. There is no universal "under 100 ms".

## 2. Get a baseline

Fill in [references/measurement-report.md](references/measurement-report.md), so the second run is comparable: same data, same machine, same load, warm or cold, several runs. Use a production build (`pnpm -F @repo/backend build`, then `start`); `nest start --watch` is not evidence. Report p50, p95 and p99 with errors and throughput, not an average.

What this repository already has:

| Tool | Shows |
| --- | --- |
| `pnpm -F @repo/e2e-web perf latency` | p50 and p95 of the main routes, compared with stored numbers in CI |
| OpenTelemetry (`docs/opentelemetry.md`) | Where one request spends its time: database, Redis, handlers |
| `EXPLAIN (ANALYZE, BUFFERS)` | Why one query is slow. See `database-engineering` for when it is safe |
| `node --cpu-prof dist/main.js`, `--heap-prof`, `--inspect` | CPU and memory of the built app |
| `perf_hooks.monitorEventLoopDelay` | Whether something blocks every request |

Load tools such as k6 or autocannon aren't installed. Ask before adding one. A leak or slow growth needs a soak run of hours at steady load; the breaking point needs a stress run that keeps rising until errors appear. Never load a shared or production system without approval.

## 3. Find the limit

| Symptom | Look first at |
| --- | --- |
| One route is slow, always | Its query plan, N+1, rows fetched and thrown away |
| Everything slows down together | Event loop delay, pool waiting, one heavy route starving the rest |
| Fine alone, bad under load | Pool of 10 connections, locks, nested connections |
| CPU high | A profile. Often large JSON, Zod on big arrays, synchronous crypto or regex |
| Memory climbs and stays | Two heap snapshots under steady load. Module-level maps, listeners, closures, unbounded caches |
| Slow now and then | Garbage collection, cold caches, checkpoints, a job running |
| Slow only outside | Downstream calls: timeouts, one after another instead of together |

`await` in a loop is slow for independent work, but `Promise.all` over a thousand rows empties the pool. Bound it.

## 4. Fix that, and only that

Roughly in order of value: do less work, fetch less, fix the query, batch, do it at the same time with a limit, stream, then cache. A stream needs backpressure: use `pipeline` from `node:stream/promises`, or a slow reader fills memory.

**Cache last.** Before adding one, answer: who may see the value (it belongs in the key), what makes it stale, who clears it and after which commit, how long it may be wrong, what happens when Redis is down, and what stops a hundred misses at once from doing the same work. Never cache a permission or session in a way that outlives its removal.

A bigger pool isn't free: instances times pool size, for three pools per process (`db` with 10, `lockDb` with 5, Better Auth's with 10), must stay under the server's `max_connections`.

## 5. Measure again

The same report, side by side. Check that results are identical and errors didn't rise. State the cost: memory, write speed, complexity, staleness. If the gain is inside the noise, take the change out.

References: [Node.js profiling](https://nodejs.org/learn/getting-started/profiling), [event loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop), [PostgreSQL EXPLAIN](https://www.postgresql.org/docs/16/using-explain.html).
