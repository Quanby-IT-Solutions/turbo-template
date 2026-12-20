import { readFileSync } from "node:fs"
import { join } from "node:path"

import { BOOT_ENV_KEYS, readBootEnv } from "./boot-env"
import { envSchema } from "./env.config"

const src = join(__dirname, "..")
const read = (file: string) => readFileSync(join(src, file), "utf8")

describe("early-boot env reads", () => {
	it("reads only variables the main schema also validates", () => {
		const validated = new Set(Object.keys(envSchema))
		const unvalidated = BOOT_ENV_KEYS.filter(key => !validated.has(key))
		expect(unvalidated).toEqual([])
	})

	it("returns exactly the listed keys, raw and unvalidated", () => {
		const snapshot = readBootEnv({
			SENTRY_DSN: "https://k@o.ingest.sentry.io/1",
			OTEL_ENABLED: "yes please",
			DATABASE_URL: "postgres://not-for-early-boot",
		})
		expect(snapshot.SENTRY_DSN).toBe("https://k@o.ingest.sentry.io/1")
		// A malformed value comes through as-is: early boot must not fail on it.
		expect(snapshot.OTEL_ENABLED).toBe("yes please")
		expect(snapshot).not.toHaveProperty("DATABASE_URL")
		expect(
			Object.keys(snapshot).every(key => (BOOT_ENV_KEYS as readonly string[]).includes(key))
		).toBe(true)
	})

	it("reads process.env when called, so values dotenv loads first are seen", () => {
		const before = process.env.IMAGE_TAG
		process.env.IMAGE_TAG = "boot-env-spec"
		try {
			expect(readBootEnv().IMAGE_TAG).toBe("boot-env-spec")
		} finally {
			if (before === undefined) delete process.env.IMAGE_TAG
			else process.env.IMAGE_TAG = before
		}
	})

	it.each(["instrument.ts", "telemetry.ts"])(
		"%s reads env through readBootEnv, never process.env",
		file => {
			const code = read(file)
				.split("\n")
				.filter(line => !/^\s*(\/\/|\*|\/\*)/.test(line))
				.join("\n")
			expect(code).toContain("readBootEnv(")
			expect(code).not.toMatch(/process\s*\.\s*env|process\s*\[/)
		}
	)
})
