/**
 * Backend env reads go through the validated config, as the web app's
 * `restrictEnvAccess` does for `~/env`.
 *
 * `process.env` is an error in apps/backend `src/**`, with a message naming
 * `@/config/env.config`. The exceptions are listed here:
 * - `src/config/env.config.ts`: it is the validated config.
 * - `src/config/boot-env.ts`: the raw early-boot snapshot for `instrument.ts`
 *   and `telemetry.ts`, which must run before config loads. It returns only
 *   keys the main schema also validates (checked by `boot-env.spec.ts`).
 * - Spec files: tests set `process.env` to exercise the validation itself.
 */

const MESSAGE =
	'Read env through the validated config: `import { env } from "@/config/env.config"`. Code that runs before config loads (Sentry, OpenTelemetry) uses `readBootEnv()` from `@/config/boot-env`.'

export const BACKEND_ENV_EXCEPTIONS = [
	"src/config/env.config.ts",
	"src/config/boot-env.ts",
	"**/*.spec.ts",
	"**/*.e2e-spec.ts",
]

/**
 * For the backend preset (globs relative to apps/backend). `no-restricted-properties`
 * also catches `const { env } = process` and `process["env"]`; no other block
 * in the Nest preset sets this rule, so its options are not replaced.
 * @type {import("eslint").Linter.Config}
 */
export const backendEnvAccess = {
	files: ["src/**/*.ts"],
	ignores: BACKEND_ENV_EXCEPTIONS,
	rules: {
		"no-restricted-properties": ["error", { object: "process", property: "env", message: MESSAGE }],
	},
}
