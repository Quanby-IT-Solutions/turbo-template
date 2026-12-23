import { describe, expect, it } from "vitest"

import { SeedRefusedError } from "./seed-guard.js"
import { prepareStagingSeed, STAGING_ACCOUNT_EMAILS } from "./seed-staging.js"

const env = {
	SEED_TARGET: "staging",
	DATABASE_URL: "postgres://seed@db.staging.example.com:5432/app",
	STAGING_DATABASE_HOST: "db.staging.example.com",
	E2E_ADMIN_PASSWORD: "a".repeat(32),
	E2E_TEST_PASSWORD: "b".repeat(32),
	E2E_TEST_PASSWORD_B: "c".repeat(32),
}

describe("staging seed", () => {
	it("plans three dedicated accounts for a remote staging database", () => {
		const plan = prepareStagingSeed(env)
		expect([plan.admin.email, plan.userA.email, plan.userB.email]).toEqual(
			Object.values(STAGING_ACCOUNT_EMAILS)
		)
		expect(plan.admin.password).toBe(env.E2E_ADMIN_PASSWORD)
	})

	it("refuses production, even when told the target is staging", () => {
		expect(() => prepareStagingSeed({ ...env, NODE_ENV: "production" })).toThrow(SeedRefusedError)
	})

	it.each([undefined, "", "production", "STAGING"])("refuses SEED_TARGET=%s", target => {
		expect(() => prepareStagingSeed({ ...env, SEED_TARGET: target })).toThrow(SeedRefusedError)
	})

	it.each(["E2E_ADMIN_PASSWORD", "E2E_TEST_PASSWORD", "E2E_TEST_PASSWORD_B"])(
		"refuses a missing or guessable %s and never echoes it",
		variable => {
			for (const value of [undefined, "   ", "short-secret"]) {
				let thrown: unknown
				try {
					prepareStagingSeed({ ...env, [variable]: value })
				} catch (error) {
					thrown = error
				}
				expect(thrown).toBeInstanceOf(SeedRefusedError)
				expect(String(thrown)).toContain(variable)
				expect(String(thrown)).not.toContain("short-secret")
			}
		}
	)

	it("refuses two accounts that share a password", () => {
		expect(() =>
			prepareStagingSeed({ ...env, E2E_TEST_PASSWORD_B: env.E2E_TEST_PASSWORD })
		).toThrow(SeedRefusedError)
	})

	it("refuses a database other than the host named as staging", () => {
		for (const STAGING_DATABASE_HOST of [undefined, "", "other.example.com"]) {
			expect(() => prepareStagingSeed({ ...env, STAGING_DATABASE_HOST })).toThrow(SeedRefusedError)
		}
	})

	it("refuses a host that is named like production, even when confirmed", () => {
		const host = "app-prod.abc.rds.amazonaws.com"
		expect(() =>
			prepareStagingSeed({
				...env,
				DATABASE_URL: `postgres://seed@${host}/app`,
				STAGING_DATABASE_HOST: host,
			})
		).toThrow(SeedRefusedError)
	})

	it("needs a database URL", () => {
		expect(() => prepareStagingSeed({ ...env, DATABASE_URL: undefined })).toThrow("DATABASE_URL")
	})
})
