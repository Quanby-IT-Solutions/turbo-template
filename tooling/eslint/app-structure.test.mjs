import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import * as path from "node:path"
import { describe, it } from "node:test"
import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"

import {
	appStructurePlugin,
	classifyProgram,
	isRouteEntry,
	isRouteLogicImport,
} from "./app-structure.mjs"

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
	languageOptions: {
		parser: tseslint.parser,
		ecmaVersion: "latest",
		sourceType: "module",
		parserOptions: { ecmaFeatures: { jsx: true } },
	},
})

const rules = appStructurePlugin.rules

ruleTester.run("no-barrel", rules["no-barrel"], {
	valid: [
		"export const a = 1",
		"export { a } from './a'\nexport const b = 2",
		"import 'server-only'\nexport {}",
		"export {}",
		"export type Todo = { id: number }",
	],
	invalid: [
		{ code: "export * from './a'", errors: [{ messageId: "barrel" }] },
		{
			code: "export { a, b } from './a'\nexport { c } from './c'",
			errors: [{ messageId: "barrel" }],
		},
		{ code: "import { a } from './a'\nexport { a }", errors: [{ messageId: "barrel" }] },
		{ code: "export type { Todo } from './todo'", errors: [{ messageId: "barrel" }] },
		// A directive does not make a barrel legitimate.
		{ code: "'use client'\nexport * from './x'", errors: [{ messageId: "barrel" }] },
		{ code: "import X from './x'\nexport default X", errors: [{ messageId: "barrel" }] },
		{ code: "export { default } from './x'", errors: [{ messageId: "barrel" }] },
	],
})

ruleTester.run("no-barrel (route entry files)", rules["no-barrel"], {
	valid: [
		{
			code: "export { default } from '@/features/todos/components/todos-page'",
			filename: "/repo/apps/web/app/(site)/todos/page.tsx",
		},
		{
			code: "export { GET } from '@/features/health/route'",
			filename: "/repo/apps/web/app/api/health/route.ts",
		},
	],
	invalid: [
		{
			code: "export * from './x'",
			filename: "/repo/apps/web/app/(site)/todos/helpers.ts",
			errors: [{ messageId: "barrel" }],
		},
	],
})

ruleTester.run("no-type-only-file", rules["no-type-only-file"], {
	valid: [
		"export type A = string\nexport const a: A = 'a'",
		"export function f(): void {}",
		"type Local = string\nexport const x: Local = 'x'",
		"export {}",
		// An ambient declaration file exports nothing.
		"declare global { interface Window { app: string } }",
		"const x = 1\nexport default x",
	],
	invalid: [
		{ code: "export type A = string", errors: [{ messageId: "type-only" }] },
		{
			code: "import type { z } from 'zod'\nexport interface User { id: string }\nexport enum Role { Admin }",
			errors: [{ messageId: "type-only" }],
		},
		{ code: "type A = string\nexport type { A }", errors: [{ messageId: "type-only" }] },
		// Boilerplate that must not switch the rule off.
		{ code: "'use client'\nexport type A = string", errors: [{ messageId: "type-only" }] },
		{ code: "export type A = string\nexport {}", errors: [{ messageId: "type-only" }] },
		// Other type-level forms, and types mixed with re-exports.
		{ code: "export declare const config: { a: string }", errors: [{ messageId: "type-only" }] },
		{ code: "export namespace N { export type T = string }", errors: [{ messageId: "type-only" }] },
		{ code: "export default interface Props { a: string }", errors: [{ messageId: "type-only" }] },
		{ code: "type A = string\nexport default A", errors: [{ messageId: "type-only" }] },
		{
			code: "export type A = string\nexport { b } from './b'",
			errors: [{ messageId: "type-only" }],
		},
	],
})

ruleTester.run("thin-routes", rules["thin-routes"], {
	valid: [
		"import { TodosView } from '@/features/todos/components/todos-view'",
		"import { getSession } from '@/services/better-auth/auth-server'",
		"import { cn } from '@/core/lib/utils'",
	],
	invalid: [
		{ code: "import { useQuery } from '@tanstack/react-query'", errors: [{ messageId: "logic" }] },
		{ code: "import type { Todo } from '@repo/contracts'", errors: [{ messageId: "logic" }] },
		{ code: "import { api } from '@/core/lib/api-client'", errors: [{ messageId: "logic" }] },
		{
			code: "import { createServerApiClient } from '@/core/lib/api-server'",
			errors: [{ messageId: "logic" }],
		},
		{ code: "export { v1Contract } from '@repo/contracts'", errors: [{ messageId: "logic" }] },
		{ code: "const m = await import('@tanstack/react-query')", errors: [{ messageId: "logic" }] },
		{ code: "import { createORPCClient } from '@orpc/client'", errors: [{ messageId: "logic" }] },
		{
			code: "import { QueryClient } from '@tanstack/query-core'",
			errors: [{ messageId: "logic" }],
		},
		{ code: "const q = require('@tanstack/react-query')", errors: [{ messageId: "logic" }] },
		{ code: "type C = typeof import('@repo/contracts')", errors: [{ messageId: "logic" }] },
	],
})

const root = path.join(import.meta.dirname, "../..")

/**
 * Lints `code` as if it lived at `file`, with that workspace's real config.
 * @param {string} workspace @param {string} file @param {string} code
 */
async function structureErrors(workspace, file, code) {
	const { ESLint } = await import("eslint")
	const eslint = new ESLint({
		cwd: path.join(root, workspace),
		flags: ["unstable_native_nodejs_ts_config"],
	})
	const [result] = await eslint.lintText(code, { filePath: path.join(root, file) })
	assert.ok(result)
	assert.equal(result.messages.filter(m => m.ruleId === null).length, 0, "the fixture must parse")
	return result.messages.filter(m => m.ruleId?.startsWith("app-structure/"))
}

void describe("the presets apply the rules to apps only", () => {
	void it("apps/web: a barrel errors, naming the direct import", async () => {
		const found = await structureErrors(
			"apps/web",
			"apps/web/core/lib/utils.ts",
			"export * from './a'\n"
		)
		assert.deepEqual(
			found.map(m => m.ruleId),
			["app-structure/no-barrel"]
		)
		assert.match(found[0]?.message ?? "", /import from the source file directly/)
	})

	void it("apps/backend: a type-only file errors, naming where the types go", async () => {
		const found = await structureErrors(
			"apps/backend",
			"apps/backend/src/modules/v1/health/health.service.ts",
			"export type A = string\n"
		)
		assert.deepEqual(
			found.map(m => m.ruleId),
			["app-structure/no-type-only-file"]
		)
		assert.match(found[0]?.message ?? "", /next to their only consumer/)
	})

	void it("apps/web: .d.ts files are linted too, so renaming a type-only module does not escape", async () => {
		const { ESLint } = await import("eslint")
		const eslint = new ESLint({
			cwd: path.join(root, "apps/web"),
			flags: ["unstable_native_nodejs_ts_config"],
		})
		/** @type {unknown} */
		const config = await eslint.calculateConfigForFile(
			path.join(root, "apps/web/core/lib/todo.d.ts")
		)
		assert.ok(typeof config === "object" && config !== null && "rules" in config)
		const rules = /** @type {Record<string, unknown>} */ (config.rules)
		const level = rules["app-structure/no-type-only-file"]
		assert.equal(Array.isArray(level) ? level[0] : level, 2)
	})

	void it("apps/web app/: a route importing TanStack Query errors, pointing at features/", async () => {
		const found = await structureErrors(
			"apps/web",
			"apps/web/app/(auth)/login/page.tsx",
			"import { useQuery } from '@tanstack/react-query'\nexport const q = useQuery\n"
		)
		assert.deepEqual(
			found.map(m => m.ruleId),
			["app-structure/thin-routes"]
		)
		assert.match(found[0]?.message ?? "", /features\/<name>\//)
	})

	void it("apps/web outside app/: TanStack Query stays allowed", async () => {
		const found = await structureErrors(
			"apps/web",
			"apps/web/features/todos/api/todos.hooks.ts",
			"import { useQuery } from '@tanstack/react-query'\nexport const q = useQuery\n"
		)
		assert.equal(found.length, 0)
	})

	void it("packages/: entrypoint barrels and type files are unaffected", async () => {
		const barrel = await structureErrors(
			"packages/contracts",
			"packages/contracts/src/index.ts",
			"export * from './contracts.js'\n"
		)
		const types = await structureErrors(
			"packages/contracts",
			"packages/contracts/src/contracts.ts",
			"export type A = string\n"
		)
		assert.equal(barrel.length + types.length, 0)
	})
})

void describe("structural check: no barrel or type-only files in apps/ (ignores eslint-disable)", () => {
	void it("finds none", async () => {
		const { parse } = await import("@typescript-eslint/parser")
		const files = execFileSync("git", ["ls-files", "apps"], { cwd: root, encoding: "utf8" })
			.split("\n")
			.filter(file => /\.(ts|tsx|mts|cts|jsx)$/.test(file))
		assert.ok(files.length > 100, `expected the app sources, found ${files.length} files`)
		const offenders = files.flatMap(file => {
			const source = readFileSync(path.join(root, file), "utf8")
			const kind = classifyProgram(parse(source, { jsx: file.endsWith("x") }))
			if (!kind || (kind === "barrel" && isRouteEntry(file))) return []
			return [`${kind}: ${file}`]
		})
		assert.deepEqual(offenders, [])
	})

	void it("finds no data or logic imports in apps/web app/ routes", async () => {
		const { parse } = await import("@typescript-eslint/parser")
		const routes = execFileSync("git", ["ls-files", "apps/web/app"], {
			cwd: root,
			encoding: "utf8",
		})
			.split("\n")
			.filter(file => /\.[jt]sx?$/.test(file))
		assert.ok(routes.length > 10, `expected the route files, found ${routes.length}`)
		const offenders = routes.flatMap(file => {
			const program = parse(readFileSync(path.join(root, file), "utf8"), {
				jsx: file.endsWith("x"),
			})
			return program.body.flatMap(statement => {
				const source =
					"source" in statement && statement.source && "value" in statement.source
						? statement.source.value
						: undefined
				return typeof source === "string" && isRouteLogicImport(source)
					? [`${file}: ${source}`]
					: []
			})
		})
		assert.deepEqual(offenders, [])
	})

	void it("is not fooled by eslint-disable or by a non-index file name", async () => {
		const { parse } = await import("@typescript-eslint/parser")
		const disabled = "/* eslint-disable */\nexport * from './a'\n"
		assert.equal(classifyProgram(parse(disabled, {})), "barrel")
		assert.equal(classifyProgram(parse("export type T = 1\n", {})), "type-only")
	})
})

void describe("isRouteEntry paths", () => {
	void it("needs a route file name somewhere under a directory called app", () => {
		assert.ok(isRouteEntry("app/page.tsx"))
		assert.ok(isRouteEntry("apps/web/app/a/b/route.ts"))
		assert.ok(isRouteEntry("C:\\web\\app\\layout.jsx"))
		assert.ok(!isRouteEntry("apps/web/features/page.tsx"))
		assert.ok(!isRouteEntry("webapp/page.tsx"))
		assert.ok(!isRouteEntry("app/homepage.tsx"))
	})

	void it("stays fast on a long hostile path", () => {
		const started = performance.now()
		isRouteEntry(`${"/app/a".repeat(20_000)}!`)
		assert.ok(performance.now() - started < 500)
	})
})
