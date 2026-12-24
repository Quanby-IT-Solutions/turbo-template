import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import * as path from "node:path"
import { describe, it } from "node:test"
import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"

import { conventionsPlugin, namingProblem, sizePairs } from "./conventions.mjs"

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const root = path.join(import.meta.dirname, "../..")

void describe("namingProblem", () => {
	void it("accepts kebab-case folders and dotted kebab-case file names", () => {
		for (const ok of [
			"apps/web/features/todos/api/todos.hooks.ts",
			"apps/web/core/hooks/use-feature-flag.lazy.test.ts",
			"apps/backend/src/config/api-versions.config.ts",
			"packages/contracts/src/modules/v1/v1.contract.ts",
			"apps/web/next-env.d.ts",
		]) {
			assert.equal(namingProblem(ok), undefined, ok)
		}
	})

	void it("accepts Next.js route segments, checking the name inside", () => {
		for (const ok of [
			"apps/web/app/(site)/(protected)/todos/page.tsx",
			"apps/web/app/ingest/[...path]/route.ts",
			"apps/web/app/blog/[slug]/page.tsx",
			"apps/web/app/docs/[[...rest]]/page.tsx",
			"apps/web/app/@modal/page.tsx",
			"apps/web/app/~offline/page.tsx",
		]) {
			assert.equal(namingProblem(ok), undefined, ok)
		}
		assert.match(namingProblem("apps/web/app/(MyGroup)/page.tsx") ?? "", /folder `\(MyGroup\)`/)
		assert.match(namingProblem("apps/web/app/[userId]/page.tsx") ?? "", /folder `\[userId\]`/)
	})

	void it("accepts the other Next.js App Router conventions, under apps/web/app only", () => {
		for (const ok of [
			"apps/web/app/.well-known/assetlinks.json/route.ts",
			"apps/web/app/sitemap.xml/route.ts",
			"apps/web/app/(.)photo/page.tsx",
			"apps/web/app/(..)(..)photo/page.tsx",
			"apps/web/app/(...)photo/page.tsx",
			"apps/web/app/_components/header.tsx",
		]) {
			assert.equal(namingProblem(ok), undefined, ok)
		}
		for (const bad of [
			"apps/backend/src/[id]/x.ts",
			"packages/contracts/src/(x)/a.ts",
			"apps/web/features/_private/x.ts",
			"apps/web/app/(.)Photo/page.tsx",
			"apps/web/app/Sitemap.xml/route.ts",
		]) {
			assert.ok(namingProblem(bad), bad)
		}
	})

	void it("accepts Jest's __tests__ and __mocks__ folders", () => {
		assert.equal(namingProblem("apps/backend/src/__mocks__/redis.ts"), undefined)
		assert.equal(namingProblem("apps/backend/src/modules/__tests__/a.spec.ts"), undefined)
	})

	void it("accepts Drizzle-generated migration folders, and only under packages/db/src/migrations", () => {
		assert.equal(
			namingProblem("packages/db/src/migrations/20260101120000_add_tickets/snapshot.ts"),
			undefined
		)
		assert.match(namingProblem("packages/db/src/schema/20260101_add_tickets/x.ts") ?? "", /folder/)
	})

	void it("rejects camelCase, PascalCase, snake_case and spaces", () => {
		assert.match(
			namingProblem("apps/web/features/todos/TodoCard.tsx") ?? "",
			/file name `TodoCard.tsx`/
		)
		assert.match(namingProblem("apps/web/features/todos/useTodos.ts") ?? "", /file name/)
		assert.match(namingProblem("apps/backend/src/user_service.ts") ?? "", /file name/)
		assert.match(
			namingProblem("apps/web/features/userProfile/view.tsx") ?? "",
			/folder `userProfile`/
		)
		assert.match(namingProblem("packages/db/src/Schema/todos.ts") ?? "", /folder `Schema`/)
		assert.match(namingProblem("apps/web/core/lib/api.Client.ts") ?? "", /file name/)
	})
})

void describe("sizePairs", () => {
	void it("reads a colon inside an arbitrary value as part of the value", () => {
		assert.deepEqual(sizePairs("md:w-[length:10px] md:h-[length:10px]"), [
			{
				width: "md:w-[length:10px]",
				height: "md:h-[length:10px]",
				size: "md:size-[length:10px]",
			},
		])
	})

	void it("stays fast on a long hostile token", () => {
		const started = performance.now()
		sizePairs(`${"h-:".repeat(20_000)} ${"h-".repeat(20_000)}`)
		assert.ok(performance.now() - started < 500)
	})

	void it("finds equal w-*/h-* and gives the size-* replacement", () => {
		assert.deepEqual(sizePairs("flex w-4 h-4 items-center"), [
			{ width: "w-4", height: "h-4", size: "size-4" },
		])
		assert.deepEqual(sizePairs("h-[24px] w-[24px]"), [
			{ width: "w-[24px]", height: "h-[24px]", size: "size-[24px]" },
		])
		assert.deepEqual(sizePairs("md:w-6 md:h-6"), [
			{ width: "md:w-6", height: "md:h-6", size: "md:size-6" },
		])
		assert.deepEqual(sizePairs("w-full h-full"), [
			{ width: "w-full", height: "h-full", size: "size-full" },
		])
		assert.deepEqual(sizePairs("!w-2 !h-2"), [{ width: "!w-2", height: "!h-2", size: "!size-2" }])
		assert.deepEqual(sizePairs("w-2! h-2!"), [{ width: "w-2!", height: "h-2!", size: "size-2!" }])
		assert.deepEqual(sizePairs("w-dvh h-dvh"), [
			{ width: "w-dvh", height: "h-dvh", size: "size-dvh" },
		])
		assert.deepEqual(sizePairs("w-1/2 h-1/2"), [
			{ width: "w-1/2", height: "h-1/2", size: "size-1/2" },
		])
		assert.deepEqual(sizePairs("[&:hover]:w-4 [&:hover]:h-4"), [
			{ width: "[&:hover]:w-4", height: "[&:hover]:h-4", size: "[&:hover]:size-4" },
		])
	})

	void it("ignores unequal values, different variants and values size-* lacks", () => {
		for (const fine of [
			"w-4 h-6",
			"md:w-4 h-4",
			"w-screen h-screen",
			"w-dvw h-dvh",
			"w-screen h-screen",
			"min-w-4 min-h-4",
			"max-w-4 h-4",
			"size-4",
		]) {
			assert.deepEqual(sizePairs(fine), [], fine)
		}
	})
})

const ruleTester = new RuleTester({
	languageOptions: {
		parser: tseslint.parser,
		ecmaVersion: "latest",
		sourceType: "module",
		parserOptions: { ecmaFeatures: { jsx: true } },
	},
})

ruleTester.run("size-shorthand", conventionsPlugin.rules["size-shorthand"], {
	valid: [
		"export const a = <div className='size-4 flex' />",
		"export const b = <div className='w-4 h-6' />",
		"export const c = cn('w-4', 'h-4')",
		"export const d = 'w-4 h-4'",
	],
	invalid: [
		{
			code: "export const a = <div className='flex w-4 h-4' />",
			errors: [{ messageId: "size", data: { width: "w-4", height: "h-4", size: "size-4" } }],
		},
		{
			code: "export const a = <div className={cn('rounded w-8 h-8', active && 'md:w-10 md:h-10')} />",
			errors: [{ messageId: "size" }, { messageId: "size" }],
		},
		{
			code: "export const a = <div className={`w-3 h-3 ${x}`} />",
			errors: [{ messageId: "size" }],
		},
		{
			code: "export const a = <div className={on ? 'w-5 h-5' : 'w-6'} />",
			errors: [{ messageId: "size" }],
		},
		{
			code: "export const v = cva('w-4 h-4', { variants: { s: { lg: 'w-6 h-6' } } })",
			errors: [{ messageId: "size" }, { messageId: "size" }],
		},
		{ code: "export const k = clsx({ 'w-2 h-2': on })", errors: [{ messageId: "size" }] },
		{
			code: "export const a = <Card containerClassName='w-6 h-6' />",
			errors: [{ messageId: "size" }],
		},
		// Reported once, however the class call is nested.
		{
			code: "export const a = <div className={x ? cn('w-4 h-4') : y} />",
			errors: [{ messageId: "size" }],
		},
		{
			code: "export const a = <div className={on && cn('w-4 h-4')} />",
			errors: [{ messageId: "size" }],
		},
		{
			code: "export const a = <div className={`p-2 ${cn('w-4 h-4')}`} />",
			errors: [{ messageId: "size" }],
		},
		{
			code: "export const a = <div className={[cn('w-4 h-4')]} />",
			errors: [{ messageId: "size" }],
		},
		{ code: "export const a = cn('p-2', cn('w-4 h-4'))", errors: [{ messageId: "size" }] },
		{
			code: "export const a = cn('p-2', clsx({ x: cn('w-4 h-4') }))",
			errors: [{ messageId: "size" }],
		},
	],
})

ruleTester.run("kebab-case-path", conventionsPlugin.rules["kebab-case-path"], {
	valid: [
		{
			code: "export const a = 1",
			filename: path.join(root, "apps/web/features/todos/todo-item.tsx"),
		},
		{ code: "export const a = 1", filename: path.join(root, "tooling/eslint/SomeTool.ts") },
		{ code: "export const a = 1", filename: path.join(root, "apps/web/app/(site)/[id]/page.tsx") },
	],
	invalid: [
		{
			code: "export const a = 1",
			filename: path.join(root, "apps/web/features/todos/components/TodoCard.tsx"),
			errors: [{ messageId: "naming", data: { problem: "file name `TodoCard.tsx`" } }],
		},
		{
			code: "export const a = 1",
			filename: path.join(root, "apps/backend/src/modules/v1/userProfile/profile.service.ts"),
			errors: [{ messageId: "naming", data: { problem: "folder `userProfile`" } }],
		},
		{
			code: "export const a = 1",
			filename: path.join(root, "packages/db/src/schema/Todos.ts"),
			errors: [{ messageId: "naming", data: { problem: "file name `Todos.ts`" } }],
		},
	],
})

/**
 * Lints `code` as if it lived at `file`, with that workspace's real config.
 * @param {string} workspace @param {string} file @param {string} code
 */
async function conventionErrors(workspace, file, code) {
	const { ESLint } = await import("eslint")
	const eslint = new ESLint({
		cwd: path.join(root, workspace),
		flags: ["unstable_native_nodejs_ts_config"],
	})
	const [result] = await eslint.lintText(code, { filePath: path.join(root, file) })
	assert.ok(result)
	assert.equal(result.messages.filter(m => m.ruleId === null).length, 0, "the fixture must parse")
	return result.messages.filter(m => m.ruleId?.startsWith("conventions/"))
}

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
		if (!Array.isArray(level)) return level
		/** @type {unknown[]} */
		const parts = level
		return parts[0]
	}
}

const SQUARE = "export const A = () => <div className='flex w-4 h-4' />\n"

void describe("the presets apply the conventions", () => {
	void it("apps/web: a square w-*/h-* pair errors with the size-* replacement", async () => {
		const found = await conventionErrors(
			"apps/web",
			"apps/web/features/todos/components/todo-item.tsx",
			SQUARE
		)
		assert.deepEqual(
			found.map(m => m.ruleId),
			["conventions/size-shorthand"]
		)
		assert.match(found[0]?.message ?? "", /use `size-4`/)
	})

	void it("apps/web: vendored shadcn in core/components/ui is excluded", async () => {
		const found = await conventionErrors(
			"apps/web",
			"apps/web/core/components/ui/button.tsx",
			SQUARE
		)
		assert.equal(found.length, 0)
	})

	/** @type {[string, string][]} */
	const offPaths = [
		["apps/web", "apps/web/features/todos/components/TodoCard.tsx"],
		["apps/backend", "apps/backend/src/modules/v1/userProfile/profile.service.ts"],
		["packages/db", "packages/db/src/schema/Todos.ts"],
	]
	for (const [workspace, file] of offPaths) {
		void it(`${workspace}: a path that is not kebab-case is an error`, async () => {
			const level = await levelsAt(workspace, file)
			assert.equal(level("conventions/kebab-case-path"), 2)
		})
	}

	void it("apps/web: a kebab-case path lints clean", async () => {
		const found = await conventionErrors(
			"apps/web",
			"apps/web/features/todos/components/todo-item.tsx",
			"export const a = 1\n"
		)
		assert.equal(found.length, 0)
	})
})

void describe("structural check: every TS/TSX path in apps/ and packages/ is kebab-case", () => {
	void it("finds no violations", () => {
		const files = execFileSync("git", ["ls-files", "apps", "packages"], {
			cwd: root,
			encoding: "utf8",
		})
			.split("\n")
			.filter(file => /\.(ts|tsx|mts|cts)$/.test(file))
		assert.ok(files.length > 200, `expected the sources, found ${files.length}`)
		const offenders = files.flatMap(file => {
			const problem = namingProblem(file)
			return problem ? [`${file}: ${problem}`] : []
		})
		assert.deepEqual(offenders, [])
	})
})
