import assert from "node:assert/strict"
import * as path from "node:path"
import { describe, it } from "node:test"
import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"

import { contractFirstPlugin } from "./contract-first.mjs"

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
	languageOptions: { parser: tseslint.parser, ecmaVersion: "latest", sourceType: "module" },
})

ruleTester.run("no-raw-fetch", contractFirstPlugin.rules["no-raw-fetch"], {
	valid: [
		"import { api } from '@/core/lib/api-client'\nexport const r = api.health.check()",
		// A local binding named fetch is not the global.
		"const fetch = (x: string) => x\nexport const r = fetch('/x')",
		"export function f(fetch: () => void) { fetch() }",
		"export const r = client.fetch('/x')",
		"self.addEventListener('fetch', () => {})",
		// Type positions are not calls.
		"type F = typeof fetch\nexport type Init = Parameters<typeof fetch>[1]",
		"const { location } = window\nexport const l = location",
	],
	invalid: [
		{ code: "export const r = fetch('/x')", errors: [{ messageId: "rawFetch" }] },
		{ code: "export const f = fetch", errors: [{ messageId: "rawFetch" }] },
		{ code: "export const r = window.fetch('/x')", errors: [{ messageId: "rawFetch" }] },
		{ code: "export const r = globalThis['fetch']('/x')", errors: [{ messageId: "rawFetch" }] },
		{ code: "export const r = self.fetch('/x')", errors: [{ messageId: "rawFetch" }] },
		{
			code: "const { fetch } = window\nexport const r = fetch",
			errors: [{ messageId: "rawFetch" }],
		},
		{
			code: "const { fetch: f } = globalThis\nexport const r = f",
			errors: [{ messageId: "rawFetch" }],
		},
		{ code: "export const r = globalThis[`fetch`]", errors: [{ messageId: "rawFetch" }] },
		{
			code: "export const r = Reflect.get(globalThis, 'fetch')",
			errors: [{ messageId: "rawFetch" }],
		},
	],
})

ruleTester.run("no-raw-routes", contractFirstPlugin.rules["no-raw-routes"], {
	valid: [
		"import { Controller, UseGuards } from '@nestjs/common'",
		"import { Implement } from '@orpc/nest'",
		"import { Get } from 'some-other-lib'",
		"import * as common from '@nestjs/common'\nclass C { @common.UseGuards() m() {} }",
	],
	invalid: [
		{
			code: "import { Get, Post } from '@nestjs/common'",
			errors: [
				{ messageId: "rawRoute", data: { name: "Get" } },
				{ messageId: "rawRoute", data: { name: "Post" } },
			],
		},
		{
			code: "import { Delete as Remove } from '@nestjs/common'",
			errors: [{ messageId: "rawRoute", data: { name: "Delete" } }],
		},
		{
			code: "import * as common from '@nestjs/common'\nclass C { @common.Patch() m() {} }",
			errors: [{ messageId: "rawRoute", data: { name: "Patch" } }],
		},
		{
			code: "import { RequestMapping, Sse, Search } from '@nestjs/common'",
			errors: [
				{ messageId: "rawRoute", data: { name: "RequestMapping" } },
				{ messageId: "rawRoute", data: { name: "Sse" } },
				{ messageId: "rawRoute", data: { name: "Search" } },
			],
		},
		{
			code: "import * as c from '@nestjs/common'\nconst G = c.Get\nconst { Post } = c\nexport const d = [G, Post]",
			errors: [
				{ messageId: "rawRoute", data: { name: "Get" } },
				{ messageId: "rawRoute", data: { name: "Post" } },
			],
		},
		{
			code: "export { Get } from '@nestjs/common'",
			errors: [{ messageId: "rawRoute", data: { name: "Get" } }],
		},
	],
})

ruleTester.run(
	"no-raw-routes (re-exports only, outside modules)",
	contractFirstPlugin.rules["no-raw-routes"],
	{
		valid: [
			{
				code: "import { Get } from '@nestjs/common'\nexport const d = Get",
				options: [{ reExportsOnly: true }],
			},
			{ code: "export { Injectable } from '@nestjs/common'", options: [{ reExportsOnly: true }] },
		],
		invalid: [
			{
				code: "export { Post as Create } from '@nestjs/common'",
				options: [{ reExportsOnly: true }],
				errors: [{ messageId: "rawRoute", data: { name: "Post" } }],
			},
			{
				code: "export * from '@nestjs/common'",
				options: [{ reExportsOnly: true }],
				errors: [{ messageId: "rawRoute" }],
			},
		],
	}
)

const root = path.join(import.meta.dirname, "../..")

/**
 * Lints `code` as if it lived at `file`, with that workspace's real config.
 * @param {string} workspace @param {string} file @param {string} code
 * @returns {Promise<{ ruleId: string | null; message: string }[]>}
 */
async function lint(workspace, file, code) {
	const { ESLint } = await import("eslint")
	const eslint = new ESLint({
		cwd: path.join(root, workspace),
		flags: ["unstable_native_nodejs_ts_config"],
	})
	const [result] = await eslint.lintText(code, { filePath: path.join(root, file) })
	assert.ok(result)
	return result.messages.map(m => ({ ruleId: m.ruleId, message: m.message }))
}

/** @param {{ ruleId: string | null; message: string }[]} messages */
const restricted = messages =>
	messages.filter(m => m.ruleId?.startsWith("contract-first/") || m.ruleId === null)

void describe("web: no raw fetch in features/ and app/", () => {
	const at = "apps/web/features/todos/api/todos.hooks.ts"

	void it("errors on fetch( and points at the typed client", async () => {
		const found = restricted(await lint("apps/web", at, 'export const r = fetch("/x")\n'))
		assert.equal(found.length, 1)
		assert.match(found[0]?.message ?? "", /@\/core\/lib\/api-client/)
		assert.match(found[0]?.message ?? "", /createServerApiClient/)
		assert.match(found[0]?.message ?? "", /@repo\/contracts/)
	})

	void it("errors on window.fetch, globalThis.fetch and self.fetch", async () => {
		const code =
			'export const a = window.fetch("/x")\nexport const b = globalThis.fetch("/x")\nexport const c = self.fetch("/x")\n'
		const found = restricted(await lint("apps/web", at, code))
		assert.equal(found.length, 3)
		for (const m of found) assert.match(m.message, /@\/core\/lib\/api-client/)
	})

	void it("errors under app/ too", async () => {
		const file = "apps/web/app/(auth)/login/page.tsx"
		const found = restricted(await lint("apps/web", file, 'export const r = fetch("/x")\n'))
		assert.equal(found.length, 1)
	})

	void it("allows the one listed exception, the connectivity probe", async () => {
		const file = "apps/web/features/pwa/lib/use-online-status.ts"
		const found = restricted(await lint("apps/web", file, 'export const r = fetch("/x")\n'))
		assert.equal(found.length, 0)
	})

	void it("leaves the client module itself alone", async () => {
		const file = "apps/web/core/lib/api-client.ts"
		const found = restricted(await lint("apps/web", file, 'export const r = fetch("/x")\n'))
		assert.equal(found.length, 0)
	})
})

void describe("backend: modules route through contracts", () => {
	const at = "apps/backend/src/modules/v1/examples/todos/todos.controller.ts"

	for (const verb of ["Get", "Post", "Put", "Patch", "Delete"]) {
		void it(`errors on @${verb} and says to add the route to @repo/contracts first`, async () => {
			const code = `import { ${verb} } from "@nestjs/common"\nexport const d = ${verb}\n`
			const found = restricted(await lint("apps/backend", at, code))
			assert.equal(found.length, 1)
			assert.match(found[0]?.message ?? "", /@repo\/contracts/)
			assert.match(found[0]?.message ?? "", /@Implement/)
		})
	}

	void it("errors on an aliased import and on a namespace decorator", async () => {
		const code =
			'import * as common from "@nestjs/common"\nimport { Get as Read } from "@nestjs/common"\nexport class W {\n\t@common.Post()\n\tcreate(): void {}\n}\nexport const r = Read\n'
		const found = restricted(await lint("apps/backend", at, code))
		assert.equal(found.length, 2)
	})

	void it("allows the one listed exception, the diagnostics controller", async () => {
		const file = "apps/backend/src/modules/v1/diagnostics/diagnostics.controller.ts"
		const code = 'import { Get } from "@nestjs/common"\nexport const d = Get\n'
		assert.equal(restricted(await lint("apps/backend", file, code)).length, 0)
	})

	void it("leaves other @nestjs/common imports and non-module code alone", async () => {
		const ok =
			'import { Controller, Injectable } from "@nestjs/common"\nexport const c = [Controller, Injectable]\n'
		assert.equal(restricted(await lint("apps/backend", at, ok)).length, 0)
		const reExport = 'export { Sse } from "@nestjs/common"\n'
		const shared = "apps/backend/src/common/analytics/analytics.module.ts"
		assert.equal(restricted(await lint("apps/backend", shared, reExport)).length, 1)
		const health = "apps/backend/src/common/analytics/analytics.module.ts"
		const raw = 'import { Get } from "@nestjs/common"\nexport const d = Get\n'
		assert.equal(restricted(await lint("apps/backend", health, raw)).length, 0)
	})
})
