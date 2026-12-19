import assert from "node:assert/strict"
import * as path from "node:path"
import { describe, it } from "node:test"
import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"

import { effectsPlugin } from "./effects.mjs"

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
	languageOptions: { parser: tseslint.parser, ecmaVersion: "latest", sourceType: "module" },
})

const rule = effectsPlugin.rules["no-effect-outside-core"]

ruleTester.run("no-effect-outside-core", rule, {
	valid: [
		"import { useState, useMemo } from 'react'",
		"import { useSubscription } from '@/core/hooks/use-subscription'",
		"import * as React from 'react'\nexport const s = React.useState",
		"const React = { useEffect: () => {} }\nReact.useEffect()",
	],
	invalid: [
		{
			code: "import { useEffect } from '@/core/hooks/reexported-react'",
			errors: [{ messageId: "effect", data: { name: "useEffect" } }],
		},
		{
			code: "import { default as R } from 'react'\nR.useEffect(() => {})",
			errors: [{ messageId: "effect", data: { name: "useEffect" } }],
		},
		{
			code: "export { useLayoutEffect } from 'react'",
			errors: [{ messageId: "effect", data: { name: "useLayoutEffect" } }],
		},
		{ code: "export * from 'react'", errors: [{ messageId: "effect" }] },
		{
			code: "import { useEffect } from 'react'",
			errors: [{ messageId: "effect", data: { name: "useEffect" } }],
		},
		{
			code: "import { useLayoutEffect as useLE, useInsertionEffect } from 'react'",
			errors: [
				{ messageId: "effect", data: { name: "useLayoutEffect" } },
				{ messageId: "effect", data: { name: "useInsertionEffect" } },
			],
		},
		{
			code: "import * as React from 'react'\nReact.useEffect(() => {}, [])",
			errors: [{ messageId: "effect", data: { name: "useEffect" } }],
		},
		{
			code: "import React from 'react'\nReact.useLayoutEffect(() => {})",
			errors: [{ messageId: "effect", data: { name: "useLayoutEffect" } }],
		},
		{
			code: "import React from 'react'\nconst { useEffect } = React\nuseEffect(() => {})",
			errors: [{ messageId: "effect", data: { name: "useEffect" } }],
		},
		{
			code: "import * as React from 'react'\nReact['useEffect'](() => {})",
			errors: [{ messageId: "effect", data: { name: "useEffect" } }],
		},
	],
})

const root = path.join(import.meta.dirname, "../..")

/**
 * Lints `code` as if it lived at `file`, with apps/web's real config.
 * @param {string} file @param {string} code
 */
async function effectErrors(file, code) {
	const { ESLint } = await import("eslint")
	const eslint = new ESLint({
		cwd: path.join(root, "apps/web"),
		flags: ["unstable_native_nodejs_ts_config"],
	})
	const [result] = await eslint.lintText(code, { filePath: path.join(root, file) })
	assert.ok(result)
	assert.equal(
		result.messages.filter(m => m.ruleId === null).length,
		0,
		"the fixture must parse, so a count of 0 means the rule stayed quiet"
	)
	return result.messages.filter(m => m.ruleId === "effects/no-effect-outside-core")
}

const EFFECT = 'import { useEffect } from "react"\nexport const e = useEffect\n'

void describe("apps/web: effects only in core hooks", () => {
	void it("errors in features/, with a message that names the alternatives", async () => {
		const found = await effectErrors("apps/web/features/pwa/lib/use-online-status.ts", EFFECT)
		assert.equal(found.length, 1)
		const message = found[0]?.message ?? ""
		for (const part of ["TanStack Query", "event handler", "derived state", "core/hooks"]) {
			assert.ok(message.includes(part), `message should mention ${part}: ${message}`)
		}
	})

	void it("errors in app/", async () => {
		const found = await effectErrors("apps/web/app/global-error.tsx", EFFECT)
		assert.equal(found.length, 1)
	})

	for (const file of [
		"apps/web/core/hooks/use-mobile.ts",
		"apps/web/core/components/ui/button.tsx",
		"apps/web/services/tanstack-query/provider.tsx",
	]) {
		void it(`stays allowed in ${file.split("/").slice(2, 4).join("/")}`, async () => {
			assert.equal((await effectErrors(file, EFFECT)).length, 0)
		})
	}
})
