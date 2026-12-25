---
name: backend-reliability
description: Correct behavior when requests repeat, collide, time out or stop halfway, for apps/backend. Use for idempotency, duplicate or concurrent requests, reservations, balances and payments, retries, timeouts, external services, scheduled or background jobs, webhooks, outbox, graceful shutdown and degradation. Not for plain CRUD or for speed.
---

# Backend reliability

Assume that every request arrives twice, at the same time, and dies in the middle. Decide what should be true afterwards, then build the least that guarantees it.

**Asked only for a plan?** Fill in [references/failure-modes.md](references/failure-modes.md) and answer in the conversation.

## 1. Say what must stay true

"One charge per order." "Reserved never exceeds stock." "Every debit has a credit." Put each in the database as a constraint, or as a transaction from `database-engineering`. A Redis lock can expire while its holder is still working, so it may reduce duplicate work but never protects money or stock.

## 2. Make repeats harmless

- Naturally safe is best: set a value, upsert on a key, delete.
- Otherwise the client sends a key for one intention, and reuses it when it retries.
- The key is unique per user **and** operation, stored in the **same transaction** as the effect. A duplicate returns the recorded result.
- Store a hash of the input. The same key with different input is a client bug: answer 422 or 409, not the old result.
- Decide what a duplicate gets while the first is still running, how long keys live, and whether a failure is remembered.
- Pass your key on to a payment provider that supports one.

### What `IdempotencyInterceptor` does and doesn't do

It scopes keys to the user, makes duplicates wait on an advisory lock, and replays the stored answer for 24 hours. That suits a double-clicked "create todo". Know its limits before you use it for more:

| Limit | Why it matters |
| --- | --- |
| The handler writes through its own connection, not the interceptor's transaction | If saving the answer fails after the handler committed, a retry does the work again |
| Five run at once per process; the rest queue | Its lock lives on `lockDb`, a pool of its own, so waiting requests can't take the connections their handlers need. A slow handler, or many copies of one request, still delays other requests that send a key |
| The input is not compared | The same key with another amount returns the first answer |
| The key is not tied to a route | One key used on two routes replays the wrong answer |
| It is a cache, swept after it expires | It is not a record of what happened |

For payments, stock or anything you can't undo, write a dedicated operations table inside the business transaction.

## 3. Waiting and retrying

- Every call out of the process has a timeout, shorter than the caller's. Pass an `AbortSignal` so the work really stops.
- Retry only errors that can pass: timeouts, connection resets, 429, 502 to 504, `40001`, `40P01`. Never a validation error or a refusal.
- Two to four tries, exponential delay with jitter, honoring `Retry-After`, inside a total time limit. Retry in one layer only; three layers of three tries is 27 calls.
- **A timeout means you don't know.** Before repeating something that can't be undone, look up its state by your key.
- A circuit breaker needs a dependency that really fails slowly, and a useful answer while it is open.

## 4. Two systems, one outcome

The database and an email, queue or payment can't commit together. Don't do the outside work inside the transaction, and don't hope between the two.

**Outbox**: write the event in the same transaction as the change. A worker works in three steps, because a `skipLocked` lock ends at commit:

1. In one short transaction, pick rows with `skipLocked` and mark them `processing`, with `locked_until` and one more attempt.
2. Send, outside any transaction, with a timeout shorter than the claim.
3. Mark them done, only if the claim is still yours.

Rows whose `locked_until` has passed can be claimed again. It will sometimes send twice, so the receiver must cope. There is no exactly-once delivery; there is at-least-once with a receiver that ignores repeats.

This repository has no queue and no outbox. `@Cron` in `ExpiryCleanupService` is the only background work, and **it runs on every instance**. A job that must run once needs a unique row per job and scheduled time, inserted first, with a state and a `locked_until` like the outbox, so a run that dies can be picked up. Use the scheduled time, not the current one. An advisory lock only stops two from overlapping: an instance whose clock is a little behind runs it again after the first has finished. Adding a queue needs approval.

## 5. Jobs

Small batches, safe to run again, progress saved, a limit on attempts, then set aside where a person will see it. Log start, end and count. A failed run must not crash the process, and must not be silent.

## 6. Degrade and stop on purpose

- Decide per dependency whether to fail open or closed. When a configured Redis is unreachable, API rate limits fail **open**, sign-in limits count **per process**, and permissions fall back to the **database**. With none configured, all limits count per process. `redis-caching` explains why; keep it.
- On SIGTERM: stop taking requests, finish what is running, flush, exit within the platform's grace period. New long-running work must notice it.

## 7. Prove it

Send duplicates one after another and at the same time. Fail the step after each write. Assert the final rows and count the side effects, not only the response. `backend-verification` lists the evidence for each claim.

References: [explicit locking](https://www.postgresql.org/docs/16/explicit-locking.html), [`SKIP LOCKED`](https://www.postgresql.org/docs/16/sql-select.html#SQL-FOR-UPDATE-SHARE), [HTTP `Retry-After`](https://www.rfc-editor.org/rfc/rfc9110#field.retry-after).
