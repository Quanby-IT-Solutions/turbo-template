import "dotenv/config"

import path from "node:path"
import { pathToFileURL } from "node:url"
import { eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import { roles, schema, userRoles, users } from "./schema.js"
import { upsertE2eUser, type E2eSeedUserPlan } from "./seed-e2e-users.js"
import { assertSeedAllowed, SeedRefusedError } from "./seed-guard.js"

/**
 * The accounts the post-deploy run signs in as on staging.
 *
 * Separate from `pnpm db:seed` and `db:seed:e2e`, which are for local
 * databases: this one is meant for a remote database, so it demands an explicit
 * target, the staging database's host named a second time, long distinct
 * passwords, and never runs as production. It creates no sample data and no
 * other account.
 */
export const STAGING_ACCOUNT_EMAILS = {
	admin: "staging-e2e-admin@turbo-template.local",
	userA: "staging-e2e-user-a@turbo-template.local",
	userB: "staging-e2e-user-b@turbo-template.local",
} as const

const MINIMUM_PASSWORD_LENGTH = 24

export interface StagingSeedPlan {
	databaseUrl: string
	admin: E2eSeedUserPlan
	userA: E2eSeedUserPlan
	userB: E2eSeedUserPlan
}

function strongPassword(env: NodeJS.ProcessEnv, variable: string): string {
	const value = env[variable]?.trim() ?? ""
	if (value.length < MINIMUM_PASSWORD_LENGTH) {
		throw new SeedRefusedError(
			`Refusing to seed staging: ${variable} must be at least ${MINIMUM_PASSWORD_LENGTH} characters. Generate one with: openssl rand -base64 32`
		)
	}
	return value
}

/** @throws {SeedRefusedError} before any connection is opened */
export function prepareStagingSeed(env: NodeJS.ProcessEnv): StagingSeedPlan {
	const databaseUrl = env.DATABASE_URL
	if (!databaseUrl) throw new Error("DATABASE_URL environment variable is not set")
	if (env.SEED_TARGET !== "staging") {
		throw new SeedRefusedError("Refusing to seed staging: set SEED_TARGET=staging.")
	}
	// NODE_ENV is often unset on an operator's machine, so the host has to be
	// named as well: a pasted production URL does not match what was typed.
	const { hostname } = new URL(databaseUrl)
	if (env.STAGING_DATABASE_HOST?.trim() !== hostname || /prod/i.test(hostname)) {
		throw new SeedRefusedError(
			"Refusing to seed staging: set STAGING_DATABASE_HOST to the host in DATABASE_URL. A host named like production is always refused."
		)
	}
	// Remote is the point here; production is still refused.
	assertSeedAllowed({ nodeEnv: env.NODE_ENV, databaseUrl, allowRemote: true })

	const passwords = [
		strongPassword(env, "E2E_ADMIN_PASSWORD"),
		strongPassword(env, "E2E_TEST_PASSWORD"),
		strongPassword(env, "E2E_TEST_PASSWORD_B"),
	] as const
	if (new Set(passwords).size !== passwords.length) {
		throw new SeedRefusedError("Refusing to seed staging: each account needs its own password.")
	}
	const [admin, userA, userB] = passwords

	return {
		databaseUrl,
		admin: {
			id: "staging-e2e-admin",
			email: STAGING_ACCOUNT_EMAILS.admin,
			name: "Staging E2E Admin",
			password: admin,
		},
		userA: {
			id: "staging-e2e-user-a",
			email: STAGING_ACCOUNT_EMAILS.userA,
			name: "E2E Test User",
			password: userA,
		},
		userB: {
			id: "staging-e2e-user-b",
			email: STAGING_ACCOUNT_EMAILS.userB,
			name: "E2E User B",
			password: userB,
		},
	}
}

async function seedStaging() {
	const plan = prepareStagingSeed(process.env)
	const pool = new Pool({ connectionString: plan.databaseUrl })
	const db = drizzle({ client: pool, schema })
	const now = new Date()

	try {
		await db.transaction(async tx => {
			for (const account of [plan.admin, plan.userA, plan.userB]) {
				await upsertE2eUser(tx, account, now)
			}
			await tx.insert(roles).values({ name: "Admin" }).onConflictDoNothing()
			const [role] = await tx.select().from(roles).where(eq(roles.name, "Admin")).limit(1)
			const [admin] = await tx.select().from(users).where(eq(users.email, plan.admin.email))
			if (!role || !admin) throw new Error("The staging admin could not be given its role")
			await tx.insert(userRoles).values({ userId: admin.id, roleId: role.id })
		})
		console.log(
			`Staging accounts ready: ${Object.values(STAGING_ACCOUNT_EMAILS).join(", ")}. Passwords were not printed.`
		)
	} finally {
		await pool.end()
	}
}

const entry = process.argv[1]
if (entry && import.meta.url === pathToFileURL(path.resolve(entry)).href) {
	void seedStaging().catch(error => {
		console.error(error instanceof SeedRefusedError ? error.message : error)
		process.exitCode = 1
	})
}
