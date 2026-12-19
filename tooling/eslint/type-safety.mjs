import { existsSync } from "node:fs"
import * as path from "node:path"

/**
 * Type-safety rules shared by every preset (nest, next, pkg).
 *
 * These are errors, not warnings: an `any` or an unchecked promise in one file
 * becomes the precedent the next change copies. Fix a finding by typing the
 * value at its boundary (parse it with a Zod schema, or annotate it `unknown`
 * and narrow), never with a cast.
 *
 * @type {import("eslint").Linter.RulesRecord}
 */
export const typeSafetyRules = {
	"@typescript-eslint/no-explicit-any": "error",
	"@typescript-eslint/no-floating-promises": "error",
	"@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
	"@typescript-eslint/no-unsafe-argument": "error",
	"@typescript-eslint/no-unsafe-assignment": "error",
	"@typescript-eslint/no-unsafe-member-access": "error",
	"@typescript-eslint/no-unsafe-call": "error",
	"@typescript-eslint/no-unsafe-return": "error",
	"@typescript-eslint/consistent-type-imports": [
		"error",
		{ prefer: "type-imports", fixStyle: "inline-type-imports" },
	],
}

export const ANY_GUIDANCE =
	"Do not use `any`. Parse the value with the matching Zod schema from `@repo/contracts`, or type it `unknown` and narrow it. See tooling/eslint/type-safety.mjs."

/** Test files: the allowlist may name only these, and `anyGuidance` skips them. */
export const TEST_FILE = /\.(spec|test)\.tsx?$/
const TEST_FILE_GLOBS = ["**/*.spec.ts", "**/*.spec.tsx", "**/*.test.ts", "**/*.test.tsx"]

/**
 * `no-explicit-any` cannot take a custom message, so this companion reports
 * the same node with one that names the fix. It covers product code only:
 * test files keep the plain rule and the allowlist below.
 *
 * It owns `no-restricted-syntax` for these files. A later block that sets the
 * same rule replaces this selector, so add new selectors here instead.
 *
 * @type {import("eslint").Linter.Config}
 */
export const anyGuidance = {
	files: ["**/*.ts", "**/*.tsx"],
	ignores: TEST_FILE_GLOBS,
	rules: {
		"no-restricted-syntax": ["error", { selector: "TSAnyKeyword", message: ANY_GUIDANCE }],
	},
}

const UNSAFE_RULES = new Set(
	Object.keys(typeSafetyRules).filter(
		rule => rule.includes("no-unsafe-") || rule.endsWith("no-explicit-any")
	)
)

const REPO_ROOT = path.resolve(import.meta.dirname, "../..")

// Reasons, so each entry says why the test cannot type the value itself.
const MOCK = "jest/vitest mock factories and `mock.calls`/`mock.results` are typed `any`"
const MATCHER = "asymmetric matchers (`expect.any`, `expect.objectContaining`) return `any`"
const BODY = "supertest `res.body` and `JSON.parse` results are `any`"
const REQUIRE = "`require()` after `jest.resetModules()` returns `any`"
const EVENT = "captured Sentry events are read as loose records to assert on nested fields"

/**
 * Test files allowed to break the `no-unsafe-*` / `no-explicit-any` rules,
 * keyed by workspace (path from the repo root). Product code is never listed:
 * `typeSafetyTestAllowlist` throws on a non-test file, a missing file, a rule
 * outside the unsafe set, or an empty reason, so a bad entry fails lint.
 *
 * Remove an entry once its file is typed. New test code should type its mocks
 * (`jest.fn<Fn>()`, `vi.fn<Fn>()`) instead of joining this list.
 */
export const TYPE_SAFETY_TEST_ALLOWLIST = {
	"apps/backend": [
		{
			file: "src/common/auth-body-limit.spec.ts",
			rules: ["no-unsafe-assignment", "no-unsafe-member-access"],
			reason: `${MATCHER}; ${BODY}`,
		},
		{
			file: "src/common/filters/client-request-error.spec.ts",
			rules: ["no-unsafe-member-access"],
			reason: MOCK,
		},
		{
			file: "src/common/filters/http-exception.filter.spec.ts",
			rules: ["no-unsafe-assignment", "no-unsafe-member-access", "no-unsafe-return"],
			reason: `${MOCK}; ${MATCHER}`,
		},
		{
			file: "src/common/filters/sentry-exception.filter.spec.ts",
			rules: ["no-unsafe-assignment", "no-unsafe-member-access", "no-unsafe-return"],
			reason: `${MOCK}; ${MATCHER}`,
		},
		{
			file: "src/common/redis/redis.module.spec.ts",
			rules: ["no-unsafe-assignment", "no-unsafe-return"],
			reason: `${MOCK}; ${MATCHER}`,
		},
		{ file: "src/config/request-id.spec.ts", rules: ["no-unsafe-member-access"], reason: BODY },
		{
			file: "src/config/sentry-request-id.spec.ts",
			rules: ["no-explicit-any", "no-unsafe-member-access", "no-unsafe-return"],
			reason: `${EVENT}; ${BODY}`,
		},
		{
			file: "src/instrument.spec.ts",
			rules: ["no-explicit-any", "no-unsafe-member-access", "no-unsafe-return"],
			reason: `${MOCK}; ${EVENT}`,
		},
		{
			file: "src/modules/v1/examples/todos/todos.controller.spec.ts",
			rules: ["no-unsafe-assignment", "no-unsafe-member-access"],
			reason: REQUIRE,
		},
		{
			file: "src/modules/v1/tickets/tickets.controller.spec.ts",
			rules: ["no-unsafe-return"],
			reason: MOCK,
		},
		{
			file: "src/shared/guards/rbac.guard.spec.ts",
			rules: ["no-unsafe-member-access"],
			reason: REQUIRE,
		},
		{
			file: "src/shared/guards/session-auth.guard.spec.ts",
			rules: ["no-unsafe-return"],
			reason: MOCK,
		},
		{
			file: "src/shared/guards/throttler-proxy.guard.spec.ts",
			rules: ["no-unsafe-member-access", "no-unsafe-return"],
			reason: `${MOCK}; ${BODY}`,
		},
	],
	"apps/web": [
		{
			file: "core/components/feature-preview-badge.test.tsx",
			rules: ["no-unsafe-return"],
			reason: MOCK,
		},
		{ file: "features/auth/api/session.hooks.test.tsx", rules: ["no-unsafe-return"], reason: MOCK },
		{
			file: "features/auth/forgot-password/api/forgot-password.hooks.test.tsx",
			rules: ["no-unsafe-assignment", "no-unsafe-member-access", "no-unsafe-return"],
			reason: MOCK,
		},
		{
			file: "features/auth/login/api/login.hooks.test.tsx",
			rules: ["no-unsafe-assignment", "no-unsafe-member-access", "no-unsafe-return"],
			reason: MOCK,
		},
		{
			file: "features/auth/register/api/register.hooks.test.tsx",
			rules: ["no-unsafe-assignment", "no-unsafe-member-access", "no-unsafe-return"],
			reason: MOCK,
		},
		{
			file: "features/auth/reset-password/api/reset-password.hooks.test.tsx",
			rules: ["no-unsafe-assignment", "no-unsafe-member-access", "no-unsafe-return"],
			reason: MOCK,
		},
		{
			file: "features/auth/verify-email/api/verify-email.hooks.test.tsx",
			rules: ["no-unsafe-assignment", "no-unsafe-member-access", "no-unsafe-return"],
			reason: MOCK,
		},
		{
			file: "services/analytics/analytics-identity-stamp.test.tsx",
			rules: ["no-unsafe-return"],
			reason: MOCK,
		},
		{
			file: "services/better-auth/auth-server.test.ts",
			rules: ["no-unsafe-assignment"],
			reason: MATCHER,
		},
	],
	"packages/auth": [
		{ file: "src/mailer/transport-factory.spec.ts", rules: ["no-unsafe-assignment"], reason: MOCK },
	],
}

/**
 * Config blocks that switch off the listed rules for one workspace's
 * allowlisted test files. Call it from the workspace's eslint.config.mjs with
 * `import.meta.dirname`.
 *
 * @param {string} workspaceDir absolute path of the workspace
 * @param {Record<string, Array<{ file: string, rules: string[], reason: string }>>} [allowlist]
 * @returns {import("eslint").Linter.Config[]}
 */
export function typeSafetyTestAllowlist(workspaceDir, allowlist = TYPE_SAFETY_TEST_ALLOWLIST) {
	const workspace = path.relative(REPO_ROOT, workspaceDir).split(path.sep).join("/")
	const entries = allowlist[workspace] ?? []

	return entries.map(({ file, rules, reason }) => {
		const where = `${workspace}/${file}`
		if (!TEST_FILE.test(file)) {
			throw new Error(
				`Type-safety allowlist: ${where} is not a test file. Fix product code instead.`
			)
		}
		if (!existsSync(path.join(workspaceDir, file))) {
			throw new Error(`Type-safety allowlist: ${where} does not exist. Remove the entry.`)
		}
		if (typeof reason !== "string" || reason.trim().length === 0) {
			throw new Error(`Type-safety allowlist: ${where} needs a reason.`)
		}
		if (rules.length === 0) {
			throw new Error(`Type-safety allowlist: ${where} lists no rules. Remove the entry.`)
		}
		/** @type {Record<string, "off">} */
		const off = {}
		for (const rule of rules) {
			const name = `@typescript-eslint/${rule}`
			if (!UNSAFE_RULES.has(name)) {
				throw new Error(
					`Type-safety allowlist: ${where} may only relax no-explicit-any or no-unsafe-* rules, not ${rule}.`
				)
			}
			off[name] = "off"
		}
		return { files: [file], rules: off }
	})
}
