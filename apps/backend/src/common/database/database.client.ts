import { drizzle } from "drizzle-orm/node-postgres"

import { schema } from "@repo/db/schema"

import { env } from "@/config/env.config"

/**
 * Singleton database client instance
 * Initialized once at module load time using validated environment variables
 *
 * Drizzle manages its own connection pool internally.
 *
 * @example
 * ```typescript
 * import { db } from "@/common/database/database.client"
 *
 * const todos = await db.select().from(todos)
 * ```
 */
export const db = drizzle(env.DATABASE_URL, { schema })

/**
 * A separate, small pool for transactions that only hold a lock while other
 * code does the work through {@link db}, as `IdempotencyInterceptor` does.
 *
 * Holding such a lock on `db` freezes the process: once every connection is
 * held by a lock, the work each lock is waiting for can't get one either. Here
 * the holders can only fill their own pool, and the next ones queue for it.
 *
 * Never run the work itself on this pool, or the same freeze is back.
 *
 * `max` is how many of these transactions one process runs at once. It adds to
 * the connections each instance may open, next to `db` and Better Auth's pool.
 */
export const lockDb = drizzle({
	connection: { connectionString: env.DATABASE_URL, max: 5 },
	schema,
})
