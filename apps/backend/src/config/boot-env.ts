/**
 * The few env variables read before validated config loads.
 *
 * `instrument.ts` (Sentry) and `telemetry.ts` (OpenTelemetry) run before
 * `AppModule`, ahead of the libraries they instrument, and deliberately do not
 * import `@/config/env.config`: its fail-fast validation would let one
 * unrelated bad variable kill the crash reporter exactly when it is needed.
 * They read through `readBootEnv()` instead, which returns only the keys
 * below, raw and unvalidated, so every caller degrades to a no-op on a bad
 * value.
 *
 * Every key here is also declared in the main schema (`envSchema` in
 * `env.config.ts`), which validates it for the rest of the app. A unit test
 * (`boot-env.spec.ts`) compares the two lists. This file and `env.config.ts`
 * are the only backend modules allowed to read `process.env`.
 */
import type { envSchema } from "@/config/env.config"

export const BOOT_ENV_KEYS = [
	"NODE_ENV",
	"PORT",
	"IMAGE_TAG",
	"SENTRY_ENABLED",
	"SENTRY_DSN",
	"SENTRY_ENVIRONMENT",
	"SENTRY_TRACES_SAMPLE_RATE",
	"OTEL_ENABLED",
	"OTEL_EXPORTER_OTLP_ENDPOINT",
	"OTEL_SERVICE_NAME",
	// Type-only check, so the import above never loads (and never validates)
	// the config on the early-boot path.
] as const satisfies readonly (keyof typeof envSchema)[]

export type BootEnvKey = (typeof BOOT_ENV_KEYS)[number]
export type BootEnv = Readonly<Partial<Record<BootEnvKey, string>>>

/**
 * A raw snapshot of just the early-boot keys, read when called (after
 * `dotenv/config` has populated `process.env`).
 */
export function readBootEnv(source: NodeJS.ProcessEnv = process.env): BootEnv {
	const snapshot: Partial<Record<BootEnvKey, string>> = {}
	for (const key of BOOT_ENV_KEYS) {
		const value = source[key]
		if (value !== undefined) snapshot[key] = value
	}
	return snapshot
}
