import { afterEach, describe, expect, it, vi } from "vitest"

const KEY = "NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE"

async function rateFor(value: string) {
	vi.resetModules()
	vi.stubEnv("SKIP_ENV_VALIDATION", "")
	vi.stubEnv(KEY, value)
	return (await import("@/env")).env[KEY]
}

afterEach(() => {
	vi.unstubAllEnvs()
})

describe("the web trace sample rate", () => {
	// A Docker build passes an unset build argument through as an empty string.
	it("reads an empty value as unset, so the browser default applies", async () => {
		expect(await rateFor("")).toBeUndefined()
		expect(await rateFor("  ")).toBeUndefined()
	})

	it("keeps a configured rate, including zero", async () => {
		expect(await rateFor("0")).toBe(0)
		expect(await rateFor("0.5")).toBe(0.5)
	})
})
