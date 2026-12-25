# Concurrency

## 1. Write the interleaving down

For every read that decides a write, draw two requests side by side:

| Time | Request A | Request B |
| --- | --- | --- |
| 1 | reads `stock = 1` | |
| 2 | | reads `stock = 1` |
| 3 | writes `stock = 0` | |
| 4 | | writes `stock = 0` |

One item was sold twice, and both transactions committed. If you can fill in such a table, the code is wrong, even inside `db.transaction`.

## 2. Pick the smallest thing that closes it

**A constraint.** "One per user", "never negative", "no double booking". It holds for every writer, including ones written later. Answer a violation with 409, and catch it **outside** `db.transaction`: after an error PostgreSQL refuses every further statement in that transaction. To carry on inside, use `onConflictDoNothing`.

**One atomic statement.** The condition and the change go together:

```ts
const [item] = await db
	.update(items)
	.set({ stock: sql`${items.stock} - ${quantity}` })
	.where(and(eq(items.id, id), gte(items.stock, quantity)))
	.returning()
if (!item) throw new ORPCError("CONFLICT", { message: "Not enough stock" })
```

The contract must require a positive quantity, or `-5` passes the check and adds stock. A `check (stock >= 0)` backs it up.

For "insert unless it exists", use `onConflictDoNothing` or `onConflictDoUpdate` on a unique key.

**A row lock**, when the decision needs several reads. `RbacService.removeRole` does this for the last Admin:

```ts
await db.transaction(async tx => {
	const [wallet] = await tx
		.select({ id: wallets.id, balance: wallets.balance })
		.from(wallets)
		.where(and(eq(wallets.id, id), eq(wallets.ownerId, userId)))
		.for("update")
	// decide and write with tx, never db
})
```

- It locks rows that exist. It can't stop another request from inserting a new one; that needs a constraint, a lock on a parent row, or `serializable`.
- Lock several rows in one fixed order, such as by id. Two orders make a deadlock.
- Queue workers: `.for("update", { skipLocked: true })`. The lock ends at commit, so also record who claimed the row and until when; see `backend-reliability`.

**A version column**, when a person edits for minutes: `where id = ? and version = ?`, and 409 when no row changes.

**`serializable`**, when the rule spans rows you can't name in advance:

```ts
await db.transaction(work, { isolationLevel: "serializable" })
```

It is only correct with a retry around it, and every transaction touching that rule must use it.

**An advisory lock**, when there is no row to lock. Use `pg_advisory_xact_lock`, which ends with the transaction. Session locks leak through a pool. `hashtext` gives 32 bits, so two keys can share a lock: that costs waiting, not correctness.

## 3. Retry only what is safe

Retry the whole transaction, not the statement, for `40001` (serialization failure) and `40P01` (deadlock). Three to five attempts, growing random delay. Drizzle wraps the driver's error, so the code is on `error.cause`. Don't retry other errors, and nothing that already had an effect outside the database.

## 4. Test it for real

- Real PostgreSQL, `Promise.allSettled` over the real service, then assert the final rows and how many succeeded.
- One round often passes by luck. `privilege-guards.spec.ts` repeats ten times, and says why.
- Remove the lock and watch the test fail. A race test that never failed proves nothing.
