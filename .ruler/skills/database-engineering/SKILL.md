---
name: database-engineering
description: PostgreSQL design and correctness for packages/db and Drizzle in this repository. Use for schema and constraints, indexes, slow or N+1 queries, EXPLAIN, pagination, connection pools, transactions, isolation, row locks, deadlocks, races, tenant filters and planning safe migrations. Not for simple reads and writes on an existing table, which drizzle-postgres covers.
---

# Database engineering

`drizzle-postgres` shows how to write it here. This skill decides whether it is right. For the SQL behind a rule, open the matching file in `supabase-postgres-best-practices/references/`, not the whole folder, and read `.ruler/OVERRIDES.md` first.

PostgreSQL 16, `drizzle-orm` 1.0.0-beta.20, `pg` 8. Tables are in `packages/db/src/schema.ts`.

**Asked only for a plan?** Give the schema, the query, the interleaving and the migration steps. Run nothing.

## Schema

- Constraints before code: `notNull`, foreign keys with a chosen `onDelete`, `unique`, `check`. Application checks don't survive a second writer.
- Text columns with `.$type<...>()` are checked by TypeScript only. Add a `check` when a wrong value would do harm.
- Money is `numeric` or integer minor units, never a float. New timestamps: decide on `withTimezone` instead of copying the neighbor.
- PostgreSQL does not index foreign keys. Add the index when you filter, join or cascade on it. `todos.author_id` and `tickets.author_id` have none today, so don't copy that to a table that will grow.
- Normalize first. Use `jsonb` for data you store and return, not for data you filter on.

## Queries

- Select the columns you need, bound every list, and order by something unique.
- Page with a cursor, as `AuditService.list` does: order by a unique key, ask for `limit + 1`.
- A query inside a loop is an N+1. Use a join or `inArray`.
- Put ownership and tenant filters in the query itself, on every table that needs one.
- Before adding an index, look at the plan. Column order: equality first, then range or sort. A partial index suits a filter that is always there. Every index makes writes slower.

### Reading a plan

`EXPLAIN` only plans. **`EXPLAIN ANALYZE` runs the statement**, writes included. Run it on a local or throwaway database with realistic row counts. Wrap a write in a transaction and roll it back. Never run it on production without approval.

Compare estimated with actual rows, look for rows removed by a filter, and read `BUFFERS`. A sequential scan of a small table is fine. Refresh statistics with `ANALYZE` first.

## Transactions and races

A transaction makes changes atomic. **At the default `read committed` it does not stop two requests from reading the same value and both writing.** Read [references/concurrency.md](references/concurrency.md) before you write a check followed by a write.

- Prefer, in this order: a constraint; one atomic statement; a row lock; `serializable` with retries.
- Inside `db.transaction(async tx => ...)`, use only `tx`. Calling `db` there takes a second connection, outside the transaction. The pool holds 10 and waits without a limit, so ten such requests at once stop every query in the process.
- No HTTP calls, email or Redis work inside a transaction.

## Migrations

Read [references/migrations.md](references/migrations.md) for any table that has data. Generate with `pnpm db:generate` and review the SQL in its own commit. Running `db:migrate`, `db:push` or a reset against anything shared needs approval.

## Evidence

A schema or query change comes with the SQL it produces. "Faster" needs the plan before and after, on the same data. "Safe under concurrency" needs competing transactions on real PostgreSQL; mocks can't show it. `backend-verification` has the details.

References: [isolation](https://www.postgresql.org/docs/16/transaction-iso.html), [locking](https://www.postgresql.org/docs/16/explicit-locking.html), [EXPLAIN](https://www.postgresql.org/docs/16/using-explain.html), [indexes](https://www.postgresql.org/docs/16/indexes.html), [Drizzle](https://orm.drizzle.team/docs/transactions).
