import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import * as path from "node:path"
import { describe, it } from "node:test"
import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"

import { appStructurePlugin, classifyProgram } from "./app-structure.mjs"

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
	],
})

ruleTester.run("no-type-only-file", rules["no-type-only-file"], {
	valid: [
		"export type A = string\nexport const a: A = 'a'",
		"export function f(): void {}",
		"type Local = string\nexport const x: Local = 'x'",
		"export {}",
	],
	invalid: [
		{ code: "export type A = string", errors: [{ messageId: "type-only" }] },
		{
			code: "import type { z } from 'zod'\nexport interface User { id: string }\nexport enum Role { Admin }",
			errors: [{ messageId: "type-only" }],
		},
		{ code: "type A = string\nexport type { A }", errors: [{ messageId: "type-only" }] },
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
			.filter(file => /\.(ts|tsx|mts|cts)$/.test(file) && !file.endsWith(".d.ts"))
		assert.ok(files.length > 100, `expected the app sources, found ${files.length} files`)
		const offenders = files.flatMap(file => {
			const source = readFileSync(path.join(root, file), "utf8")
			const kind = classifyProgram(parse(source, { jsx: file.endsWith("x") }))
			return kind ? [`${kind}: ${file}`] : []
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
