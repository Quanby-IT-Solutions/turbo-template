import { execFileSync } from "node:child_process"
import eslintComments from "@eslint-community/eslint-plugin-eslint-comments"

/**
 * Every `eslint-disable` is a precedent, so they are rare, explained and
 * counted.
 *
 * - `eslintCommentRules`: a directive must say why (`-- reason`), name its
 *   rules, be used, and close a block it opens. Errors in every preset.
 * - `relaxedForTestsAndCli`: tests, test setup and CLI entrypoints may use
 *   `console` and raw `process.env` by config, so they need no directives.
 * - `loggerModules`: one logger module per runtime holds the only `console`
 *   call (`apps/web/core/lib/logger.ts`, `packages/auth/src/logger.ts`).
 * - `disable-allowlist.json` lists every remaining directive, with its reason.
 *   `disable-comments.test.mjs` fails when the source and that file disagree,
 *   and reports the total, so the count only grows through a PR that edits the
 *   allowlist. It is data, not comments, so a comment audit never touches it.
 */

const PLUGIN = "@eslint-community/eslint-comments"

/** @type {import("eslint").Linter.Config} */
export const eslintCommentRules = {
	plugins: { [PLUGIN]: /** @type {import("eslint").ESLint.Plugin} */ (eslintComments) },
	linterOptions: { reportUnusedDisableDirectives: "error" },
	rules: {
		[`${PLUGIN}/require-description`]: "error",
		[`${PLUGIN}/no-unlimited-disable`]: "error",
		[`${PLUGIN}/no-unused-disable`]: "error",
		[`${PLUGIN}/disable-enable-pair`]: "error",
	},
}

/**
 * Tests, test setup and CLI entrypoints: printing and reading raw env are the
 * point there. Globs are relative to each workspace.
 * @param {string[]} files
 * @returns {import("eslint").Linter.Config}
 */
export const relaxedForTestsAndCli = files => ({
	files,
	rules: { "no-console": "off", "no-restricted-properties": "off" },
})

/**
 * The one logger module per runtime may call `console`.
 * @param {string[]} files
 * @returns {import("eslint").Linter.Config}
 */
export const loggerModules = files => ({ files, rules: { "no-console": "off" } })

const SOURCE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/

/**
 * Tracked JS/TS source files in the code directories, repo-relative.
 * @param {string} root
 * @returns {string[]}
 */
export function trackedSourceFiles(root) {
	// Code directories only: `.ruler/` skill templates hold placeholder syntax.
	return execFileSync("git", ["ls-files", "apps", "packages", "tooling", "scripts"], {
		cwd: root,
		encoding: "utf8",
	})
		.split("\n")
		.filter(file => SOURCE.test(file))
}

/**
 * The `eslint-disable*` directives in a file, read from its comments (not its
 * strings): kind, rules and description.
 * @param {string} file used only to pick JSX parsing
 * @param {string} source
 * @returns {Promise<{ kind: string, rules: string[], description: string }[]>}
 */
export async function disableDirectives(file, source) {
	const { parse } = await import("@typescript-eslint/parser")
	/** @type {ReturnType<typeof parse>} */
	let program
	try {
		program = parse(source, { comment: true, jsx: /x$/.test(file) })
	} catch (error) {
		// Never skip a file silently: an unread file could hide a directive.
		throw new Error(`could not parse ${file} to read its eslint-disable directives`, {
			cause: error,
		})
	}
	const directives = []
	for (const comment of program.comments ?? []) {
		const match = /^\s*(eslint-disable(?:-next-line|-line)?)(?=\s|$)(.*)$/s.exec(comment.value)
		if (!match) continue
		const [, kind = "", rest = ""] = match
		const [rulePart = "", description = ""] = rest.split(/\s--\s?/, 2)
		const rules = rulePart
			.split(",")
			.map(rule => rule.trim())
			.filter(Boolean)
		directives.push({ kind, rules, description: description.trim() })
	}
	return directives
}
