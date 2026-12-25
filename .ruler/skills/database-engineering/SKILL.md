---
name: database-engineering
description: PostgreSQL design and correctness for packages/db and Drizzle in this repository. Use for schema and constraints, indexes, slow or N+1 queries, EXPLAIN, pagination, connection pools, transactions, isolation, row locks, deadlocks, races, tenant filters and planning safe migrations. Not for simple reads and writes on an existing table, which drizzle-postgres covers.
---

# Database engineering

`drizzle-postgres` shows how to write it here. This skill decides whether it is right.

PostgreSQL 16, `drizzle-orm` 1.0.0-beta.20, `pg` 8. Tables are in `packages/db/src/schema.ts`.

**Asked only for a plan?** Give the schema, the query, the interleaving and the migration steps. Run nothing.

## Open the SQL reference for your topic

Before you write about a topic below, in a plan too, read its file in `supabase-postgres-best-practices`: one per topic you touch, never the whole folder. Read the files directly: that skill's own page adds nothing here.

| Topic | File |
| --- | --- |
| Slow query, reading a plan | [monitor-explain-analyze](../supabase-postgres-best-practices/references/monitor-explain-analyze.md) |
| Which index, column order | [query-composite-indexes](../supabase-postgres-best-practices/references/query-composite-indexes.md), or [query-partial-indexes](../supabase-postgres-best-practices/references/query-partial-indexes.md) for a filter that is always there. Then [migrations.md](references/migrations.md): `CONCURRENTLY` fails in `pnpm db:migrate` |
| Foreign keys, joins, cascades | [schema-foreign-key-indexes](../supabase-postgres-best-practices/references/schema-foreign-key-indexes.md) |
| Lists and pages | [data-pagination](../supabase-postgres-best-practices/references/data-pagination.md). Read the warning about timestamps under Queries |
| A query in a loop, bulk inserts | [data-n-plus-one](../supabase-postgres-best-practices/references/data-n-plus-one.md), [data-batch-inserts](../supabase-postgres-best-practices/references/data-batch-inserts.md) |
| Insert unless it exists | [data-upsert](../supabase-postgres-best-practices/references/data-upsert.md) |
| Locking several rows | [lock-deadlock-prevention](../supabase-postgres-best-practices/references/lock-deadlock-prevention.md). Its single-statement version can still deadlock: lock in order first |
| Workers sharing a table | [lock-skip-locked](../supabase-postgres-best-practices/references/lock-skip-locked.md) |
| Large deletes, backfills, stale statistics | [monitor-vacuum-analyze](../supabase-postgres-best-practices/references/monitor-vacuum-analyze.md). `ANALYZE` may go in a migration; `VACUUM` can't. Autovacuum settings need a measurement and approval |

For column types, primary keys, checks and migrations, this skill is enough. `.ruler/OVERRIDES.md` says which of the upstream advice doesn't apply here, and it wins.

## Schema

- Constraints before code: `notNull`, foreign keys with a chosen `onDelete`, `unique`, `check`. Application checks don't survive a second writer.
- Text columns with `.$type<...>()` are checked by TypeScript only. Add a `check` when a wrong value would do harm.
- Money is `numeric` or integer minor units, never a float. New timestamps: decide on `withTimezone` instead of copying the neighbor.
- PostgreSQL does not index foreign keys. Add the index when you filter, join or cascade on it. `sessions.user_id`, `todos.author_id` and `tickets.author_id` are examples without one today, so don't copy that to a table that will grow.
- Normalize first. Use `jsonb` for data you store and return, not for data you filter on.

## Queries

- Select the columns you need, bound every list, and order by something unique.
- Page with a cursor, as `AuditService.list` does: order by a unique key, ask for `limit + 1`. Page on the id alone when you can. **A `timestamp` cursor loses its microseconds in a JavaScript `Date`, and skips or repeats rows.** Give a **new** column `precision: 3`. On an existing one that rewrites the table, so carry the cursor as text instead: select `col::text`, and compare the column with `cursor::timestamp` (or `::timestamptz`, to match it). Test with rows inside one millisecond.
- A query inside a loop is an N+1. Use a join or `inArray`.
- Put ownership and tenant filters in the query itself, on every table that needs one.
- Before adding an index, look at the plan. Column order: equality first, then range or sort. A partial index suits a filter that is always there. Every index makes writes slower.

### Reading a plan

`EXPLAIN` only plans. **`EXPLAIN ANALYZE` runs the statement**, writes included. Run it on a local or throwaway database with realistic row counts. Wrap a write in a transaction and roll it back. Never run it on production without approval.

Compare estimated with actual rows, look for rows removed by a filter, and read `BUFFERS`. A sequential scan of a small table is fine. Refresh statistics with `ANALYZE` first.

## Transactions and races

A transaction makes changes atomic. **At the default `read committed` it does not stop two requests from reading the same value and both writing.** Read [references/concurrency.md](references/concurrency.md) before you write a check followed by a write.

- Prefer, in this order: a constraint; one atomic statement; a row lock; `serializable` with retries.
- Inside `db.transaction(async tx => ...)`, use only `tx`. Calling `db` there takes a second connection, outside the transaction. The pool holds 10 and waits without a limit, so ten such requests at once stop every query on `db`. `lockDb` is a separate pool, only for holding a lock while `db` does the work; `backend-performance` counts all the pools.
- No HTTP calls, email or Redis work inside a transaction.

## Migrations

Read [references/migrations.md](references/migrations.md) for any table that has data. Generate with `pnpm db:generate` and review the SQL in its own commit. Running `db:migrate`, `db:push` or a reset against anything shared needs approval.

## Evidence

A schema or query change comes with the SQL it produces. "Faster" needs the plan before and after, on the same data. "Safe under concurrency" needs competing transactions on real PostgreSQL; mocks can't show it. `backend-verification` has the details.

References: [isolation](https://www.postgresql.org/docs/16/transaction-iso.html), [locking](https://www.postgresql.org/docs/16/explicit-locking.html), [EXPLAIN](https://www.postgresql.org/docs/16/using-explain.html), [indexes](https://www.postgresql.org/docs/16/indexes.html), [Drizzle](https://orm.drizzle.team/docs/transactions).
