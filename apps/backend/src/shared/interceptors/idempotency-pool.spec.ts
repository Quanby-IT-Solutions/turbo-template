/**
 * A burst of idempotent requests must not freeze the database pool.
 *
 * Each request holds a connection for its lock while its handler asks for
 * another. When both came from one pool, as many simultaneous requests as the
 * pool has connections waited for each other forever, and so did every other
 * query in the process.
 *
 * Needs a real Postgres and skips without one.
 */

import { eq, inArray, sql } from "drizzle-orm"
import { firstValueFrom, of } from "rxjs"

import { idempotencyKeys } from "@repo/db/schema"

import { db, lockDb } from "@/common/database/database.client"
import { bindDbBackedTests } from "@/testing/db-ready"

import { IdempotencyInterceptor } from "./idempotency.interceptor"

const AUTHOR = "idempotency-pool-user"
const OTHER_AUTHOR = "idempotency-pool-other"

/** Well past the size of either pool. */
const BURST = 30

const dbTests = bindDbBackedTests({
	label: "idempotency-pool",
	relations: ["idempotency_keys"],
	database: db,
})
const itDb = dbTests.itDb

const interceptor = new IdempotencyInterceptor()

type Procedure = { "~orpc": { handler: (options: unknown) => Promise<unknown> } }

/** Send one request the way the oRPC adapter does: intercept, then run the handler. */
async function send(authorId: string, key: string, handler: () => Promise<unknown>) {
	const context = {
		switchToHttp: () => ({
			getRequest: () => ({
				headers: { "idempotency-key": key },
				session: { user: { id: authorId } },
			}),
		}),
	} as never
	const next = { handle: () => of({ "~orpc": { handler } }) } as never

	const procedure = (await firstValueFrom(await interceptor.intercept(context, next))) as Procedure
	return procedure["~orpc"].handler({ input: {}, context: {} })
}

/** Fail with a clear message instead of hanging until Jest gives up. */
async function withinSeconds<T>(seconds: number, work: Promise<T>): Promise<T> {
	let timer: NodeJS.Timeout | undefined
	const expired = new Promise<never>((_resolve, reject) => {
		timer = setTimeout(() => reject(new Error(`still blocked after ${seconds}s`)), seconds * 1000)
	})
	try {
		return await Promise.race([work, expired])
	} finally {
		clearTimeout(timer)
	}
}

async function cleanup() {
	await db.delete(idempotencyKeys).where(inArray(idempotencyKeys.authorId, [AUTHOR, OTHER_AUTHOR]))
}

beforeAll(() => dbTests.probe())
beforeEach(async () => {
	if (dbTests.ready) await cleanup()
})
afterAll(async () => {
	if (dbTests.ready) await cleanup()
	await Promise.all([db.$client.end(), lockDb.$client.end()])
})

describe("a burst of idempotent requests", () => {
	itDb("completes, and leaves other queries running", async () => {
		let started = () => {}
		const firstHandler = new Promise<void>(resolve => (started = resolve))
		const requests = Array.from({ length: BURST }, (_, n) =>
			send(AUTHOR, `burst-key-${n}`, async () => {
				started()
				await db.transaction(tx => tx.execute(sql`select pg_sleep(0.02)`))
				return { n }
			})
		)
		const burst = withinSeconds(4, Promise.all(requests))
		// Only once the locks are held: asked any earlier, it would get a
		// connection before the burst does and prove nothing.
		const unrelated = firstHandler.then(() => db.execute(sql`select 1`))

		const [answered, answers] = await Promise.allSettled([withinSeconds(4, unrelated), burst])

		expect(answered.status).toBe("fulfilled")
		expect(answers).toEqual({
			status: "fulfilled",
			value: Array.from({ length: BURST }, (_, n) => ({ n })),
		})
		const rows = await db.select().from(idempotencyKeys).where(eq(idempotencyKeys.authorId, AUTHOR))
		expect(rows).toHaveLength(BURST)
	})

	itDb("runs the handler once when every request is the same one", async () => {
		let runs = 0
		const duplicates = Array.from({ length: BURST }, () =>
			send(AUTHOR, "duplicate-key", async () => {
				runs++
				await db.execute(sql`select pg_sleep(0.05)`)
				return { run: runs }
			})
		)

		const answers = await withinSeconds(4, Promise.all(duplicates))

		expect(runs).toBe(1)
		expect(answers).toEqual(Array.from({ length: BURST }, () => ({ run: 1 })))
	})

	itDb("frees the lock connections when handlers fail", async () => {
		const failures = Array.from({ length: BURST }, (_, n) =>
			send(AUTHOR, `failing-key-${n}`, async () => {
				await db.execute(sql`select 1`)
				throw new Error("handler failed")
			})
		)

		const settled = await withinSeconds(4, Promise.allSettled(failures))
		expect(settled.every(result => result.status === "rejected")).toBe(true)

		// Nothing was stored, and the next request still gets through.
		const retry = send(OTHER_AUTHOR, "after-failure", () => Promise.resolve({ ok: true }))
		await expect(withinSeconds(4, retry)).resolves.toEqual({ ok: true })
		const rows = await db.select().from(idempotencyKeys).where(eq(idempotencyKeys.authorId, AUTHOR))
		expect(rows).toHaveLength(0)
	})
})
