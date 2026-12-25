# Migrations

Drizzle generates SQL. It doesn't know how big the table is, or that the old version of the app is still running.

## Know the cost

| Change | On a table with data |
| --- | --- |
| Add a nullable column, or one with a constant default | Fast, but it needs a short exclusive lock |
| Add a column with a computed default such as `random()` | Rewrites the table |
| Change a type | Usually rewrites the table and its indexes |
| `SET NOT NULL` | Scans the table under an exclusive lock, unless a validated `CHECK (col IS NOT NULL)` exists |
| Add a foreign key or check | Scans under a lock. Add it `NOT VALID`, then `VALIDATE CONSTRAINT` in a **later release** |
| `CREATE INDEX` | Blocks writes until it is built |
| `CREATE INDEX CONCURRENTLY` | Doesn't block, but **can't run in a transaction** |
| Drop or rename a column | Fast, and breaks every running copy of the app that still uses it |

**`pnpm db:migrate` runs all pending migrations in one transaction** (`drizzle-orm` 1.0.0-beta.20). So:

- A `CONCURRENTLY` statement fails there. Build that index by hand first with approval, then ship a migration with `CREATE INDEX IF NOT EXISTS`. A failed build leaves an invalid index: drop it before trying again.
- Locks from the first migration are held until the last one ends. Two files released together share one transaction, so steps that must be apart, such as `NOT VALID` and `VALIDATE`, need separate releases. So does a slow backfill.
- If one fails, none is applied.

Even a fast change waits for its lock, and every query queues behind it. Make `SET LOCAL lock_timeout = '3s';` the first statement of the reviewed migration, and try again rather than wait.

## When old and new code run together

A rolling deploy runs both. Use separate releases:

1. **Expand**: add the new column or table. Old code ignores it.
2. **Write both**: new code writes old and new, and reads old.
3. **Backfill** in batches by key, each in its own short transaction, and safe to run again. Run `ANALYZE` on the table afterwards.
4. **Switch** reads to the new one. Compare counts and samples first.
5. **Stop using**: release code that neither reads **nor writes** the old column. If it is `NOT NULL` without a default, relax that first, or inserts fail. Take the column out of `schema.ts` too: Drizzle names every column of a table in each insert, `select()` and `returning()`, so one that is still there is still used. Commit the migration that `pnpm db:generate` then writes with its `DROP` taken out and a comment saying so. Left uncommitted, the `DROP` would come back inside the next unrelated migration.
6. **Contract**: drop it with a custom migration (`drizzle-kit generate --custom`) in the next release, once no copy of the older code is running.

A new table, or a small one in an app that isn't live, needs none of this. Say so and use one migration.

## Before asking to run it

- The generated SQL was read, and hand edits are explained in a comment.
- It ran on a throwaway copy with a realistic number of rows, and took how long.
- Old code works on the new schema.
- The way back is written down. After data is dropped that means a backup, not a down migration.
- Who runs it, when, and what they watch.

`pnpm db:push` is for a local database. `README.md` says when not to mix it with `db:migrate`.
