import assert from "node:assert/strict"
import { appendFileSync, readFileSync } from "node:fs"
import * as path from "node:path"
import { describe, it } from "node:test"

import { disableDirectives, trackedSourceFiles } from "./disable-comments.mjs"

const root = path.join(import.meta.dirname, "../..")

/**
 * The rule levels the real config sets for a path (the file need not exist).
 * @param {string} workspace @param {string} file
 */
async function levelsAt(workspace, file) {
	const { ESLint } = await import("eslint")
	const eslint = new ESLint({
		cwd: path.join(root, workspace),
		flags: ["unstable_native_nodejs_ts_config"],
	})
	/** @type {unknown} */
	const config = await eslint.calculateConfigForFile(path.join(root, file))
	assert.ok(typeof config === "object" && config !== null && "rules" in config)
	const rules = /** @type {Record<string, unknown>} */ (config.rules)
	/** @param {string} rule @returns {unknown} */
	return rule => {
		const level = rules[rule]
		if (!Array.isArray(level)) return level ?? 0
		/** @type {unknown[]} */
		const parts = level
		return parts[0]
	}
}

/**
 * Messages from linting `code` as `file` with the workspace's real config.
 * @param {string} workspace @param {string} file @param {string} code
 */
async function lint(workspace, file, code) {
	const { ESLint } = await import("eslint")
	const eslint = new ESLint({
		cwd: path.join(root, workspace),
		flags: ["unstable_native_nodejs_ts_config"],
	})
	const [result] = await eslint.lintText(code, { filePath: path.join(root, file) })
	assert.ok(result)
	assert.equal(
		result.messages.filter(m => m.ruleId === null && m.fatal).length,
		0,
		"the fixture must parse"
	)
	return result.messages
}

const COMMENT_RULES = [
	"@eslint-community/eslint-comments/require-description",
	"@eslint-community/eslint-comments/no-unlimited-disable",
	"@eslint-community/eslint-comments/no-unused-disable",
	"@eslint-community/eslint-comments/disable-enable-pair",
]

/** @type {[string, string][]} */
const WORKSPACE_FILES = [
	["apps/web", "apps/web/core/lib/utils.ts"],
	["apps/backend", "apps/backend/src/modules/v1/health/health.service.ts"],
	["packages/auth", "packages/auth/src/config.ts"],
	["packages/db", "packages/db/src/seed.ts"],
	["tooling/eslint", "tooling/eslint/boundaries.mjs"],
]

void describe("warning comments are errors in every preset", () => {
	for (const [workspace, file] of WORKSPACE_FILES) {
		void it(workspace, async () => {
			const code = [
				"// TODO: deferred work",
				"/* FIXME: known defect */",
				"/**\n * HACK: temporary workaround\n */",
				"// xxx: follow-up",
				"// The todo list is empty.",
				"export {}",
			].join("\n")
			const messages = (await lint(workspace, file, code)).filter(
				message => message.ruleId === "no-warning-comments"
			)
			assert.deepEqual(
				messages.map(({ line, severity }) => [line, severity]),
				[
					[1, 2],
					[2, 2],
					[3, 2],
					[6, 2],
				]
			)
		})
	}
})

void describe("eslint-comments rules are errors in every workspace", () => {
	for (const [workspace, file] of WORKSPACE_FILES) {
		void it(workspace, async () => {
			const level = await levelsAt(workspace, file)
			for (const rule of COMMENT_RULES) assert.equal(level(rule), 2, `${rule} in ${workspace}`)
		})
	}

	void it("a directive with no description, an unlimited disable and an unused disable all error", async () => {
		const file = "apps/web/core/lib/utils.ts"
		const rules = async (/** @type {string} */ code) =>
			(await lint("apps/web", file, code)).map(m => m.ruleId)
		assert.ok(
			(await rules("// eslint-disable-next-line no-console\nconsole.log(1)\nexport {}\n")).includes(
				"@eslint-community/eslint-comments/require-description"
			)
		)
		assert.ok(
			(await rules("/* eslint-disable */\nexport const a = 1\n")).includes(
				"@eslint-community/eslint-comments/no-unlimited-disable"
			)
		)
		// Reported by the core option this config sets
		// (`reportUnusedDisableDirectives: "error"`), which the plugin's
		// no-unused-disable defers to under flat config.
		const unused = await lint(
			"apps/web",
			file,
			"// eslint-disable-next-line no-console -- nothing to disable\nexport const a = 1\n"
		)
		assert.ok(
			unused.some(
				m =>
					m.severity === 2 &&
					(m.ruleId === "@eslint-community/eslint-comments/no-unused-disable" ||
						/Unused eslint-disable directive/.test(m.message))
			)
		)
		assert.ok(
			(await rules("/* eslint-disable no-console -- left open */\nexport const a = 1\n")).includes(
				"@eslint-community/eslint-comments/disable-enable-pair"
			)
		)
		// Inline config would turn a rule off without any eslint-disable.
		assert.ok(
			(
				await rules('/* eslint no-console: "off" -- inline config */\nexport const a = 1\n')
			).includes("@eslint-community/eslint-comments/no-use")
		)
	})
})

void describe("tests, test setup and CLI entrypoints have console and env access by config", () => {
	/** @type {[string, string][]} */
	const relaxed = [
		["apps/web", "apps/web/vitest.setup.ts"],
		["apps/web", "apps/web/core/lib/utils.test.ts"],
		["packages/auth", "packages/auth/src/mailer/transport-factory.spec.ts"],
		["packages/db", "packages/db/src/seed.ts"],
		["packages/db", "packages/db/src/seed-e2e-users.ts"],
		["packages/e2e-web", "packages/e2e-web/tests/auth.spec.ts"],
	]
	for (const [workspace, file] of relaxed) {
		void it(file, async () => {
			const level = await levelsAt(workspace, file)
			assert.equal(level("no-console"), 0)
			if (workspace === "apps/web") assert.equal(level("no-restricted-properties"), 0)
		})
	}

	void it("modules a CLI imports stay strict (only the named entrypoints are relaxed)", async () => {
		const level = await levelsAt("packages/db", "packages/db/src/seed-guard.ts")
		assert.notEqual(level("no-console"), 0)
	})

	void it("product code keeps both rules", async () => {
		const web = await levelsAt("apps/web", "apps/web/core/lib/utils.ts")
		assert.notEqual(web("no-console"), 0)
		assert.notEqual(web("no-restricted-properties"), 0)
		const auth = await levelsAt("packages/auth", "packages/auth/src/config.ts")
		assert.notEqual(auth("no-console"), 0)
	})
})

void describe("one logger module per runtime holds the only console call", () => {
	void it("apps/web: core/lib/logger.ts may call console; nothing else may", async () => {
		assert.equal((await levelsAt("apps/web", "apps/web/core/lib/logger.ts"))("no-console"), 0)
		assert.notEqual(
			(await levelsAt("apps/web", "apps/web/core/lib/sentry-config.ts"))("no-console"),
			0
		)
	})

	void it("packages/auth: src/logger.ts may call console; nothing else may", async () => {
		assert.equal((await levelsAt("packages/auth", "packages/auth/src/logger.ts"))("no-console"), 0)
		assert.notEqual(
			(await levelsAt("packages/auth", "packages/auth/src/mailer/send-mail.ts"))("no-console"),
			0
		)
	})

	void it("no product file outside the loggers touches console, aliases included", async () => {
		const { parse } = await import("@typescript-eslint/parser")
		const offenders = []
		for (const file of trackedSourceFiles(root)) {
			if (!/^(apps\/web|packages\/auth)\//.test(file)) continue
			// Tests, test setup, build config and CLI scripts print by design.
			if (/(\.test|\.spec)\.tsx?$|vitest\.setup\.ts$|\/test\/|\.config\.|\/scripts\//.test(file))
				continue
			if (["apps/web/core/lib/logger.ts", "packages/auth/src/logger.ts"].includes(file)) continue
			const source = readFileSync(path.join(root, file), "utf8")
			const program = parse(source, { comment: true, range: true, jsx: /x$/.test(file) })
			// Blank out comments, so prose that mentions console does not count.
			let code = source
			for (const comment of program.comments ?? []) {
				const [start, end] = comment.range
				code = code.slice(0, start) + " ".repeat(end - start) + code.slice(end)
			}
			if (/\bconsole\b/.test(code)) offenders.push(file)
		}
		assert.deepEqual(offenders, [])
	})

	void it("only packages/auth has a logger module (any package's src/logger.ts may call console)", () => {
		const loggers = trackedSourceFiles(root).filter(file =>
			/^packages\/[^/]+\/src\/logger\.ts$/.test(file)
		)
		assert.deepEqual(loggers, ["packages/auth/src/logger.ts"])
	})
})

void describe("disableDirectives", () => {
	void it("finds line, next-line and block directives with their rules and descriptions", async () => {
		const found = await disableDirectives(
			"x.ts",
			[
				"// eslint-disable-next-line no-console -- why",
				"const a = 1 // eslint-disable-line eqeqeq, no-console",
				"/* eslint-disable no-restricted-properties -- block */",
				"const s = 'mentions eslint-disable but is a string'",
				"// a comment that mentions eslint-disable later on",
			].join("\n")
		)
		assert.deepEqual(
			found.map(d => [d.kind, d.rules.join(","), d.description]),
			[
				["eslint-disable-next-line", "no-console", "why"],
				["eslint-disable-line", "eqeqeq,no-console", ""],
				["eslint-disable", "no-restricted-properties", "block"],
			]
		)
		const config = await disableDirectives(
			"y.ts",
			'/* eslint no-console: "off" -- r */\n/* global foo */\n// global prose, not a directive\n// eslint-disable-line b, a --- sorted, triple dash\n'
		)
		assert.deepEqual(
			config.map(d => [d.kind, d.rules.join(","), d.description]),
			[
				["eslint", 'no-console: "off"', "r"],
				["global", "foo", ""],
				["eslint-disable-line", "a,b", "sorted, triple dash"],
			]
		)
	})
})

void describe("the disable-comment allowlist (data, not comments)", () => {
	void it("matches every directive in tracked source exactly, and reports the total", async t => {
		/** @type {unknown} */
		const allowlist = JSON.parse(
			readFileSync(path.join(import.meta.dirname, "disable-allowlist.json"), "utf8")
		)
		assert.ok(Array.isArray(allowlist))
		/** @type {unknown[]} */
		const entries = allowlist
		/** @type {string[]} */
		const found = []
		/** @type {string[]} */
		const inlineConfig = []
		for (const file of trackedSourceFiles(root)) {
			for (const directive of await disableDirectives(
				file,
				readFileSync(path.join(root, file), "utf8")
			)) {
				if (directive.kind.startsWith("eslint-disable"))
					found.push(`${file} ${directive.rules.join(",")}`)
				else inlineConfig.push(`${file}: ${directive.kind} ${directive.rules.join(",")}`)
			}
		}
		const report = `eslint-disable directives in tracked source: ${found.length}`
		t.diagnostic(report)
		// Visible on the CI run page, not only in the raw log.
		const summary = process.env.GITHUB_STEP_SUMMARY
		if (summary) appendFileSync(summary, `- ${report}\n`)
		assert.deepEqual(inlineConfig, [], "inline ESLint config comments are not allowed (no-use)")
		const expected = entries.flatMap(entry => {
			const e = /** @type {{ file: string, rules: string[], count: number }} */ (entry)
			return Array.from({ length: e.count }, () => `${e.file} ${[...e.rules].sort().join(",")}`)
		})
		assert.deepEqual(
			found.sort(),
			expected.sort(),
			"A new eslint-disable needs an entry in tooling/eslint/disable-allowlist.json (with a reason) in the same PR; a removed one must leave it."
		)
		for (const entry of entries) {
			const reason = /** @type {{ reason?: unknown }} */ (entry).reason
			assert.ok(
				typeof reason === "string" && reason.length > 10,
				"every allowlist entry states its reason"
			)
		}
	})
})
