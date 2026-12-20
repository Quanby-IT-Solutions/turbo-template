import assert from "node:assert/strict"
import * as path from "node:path"
import { describe, it } from "node:test"
import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"

import { timersPlugin } from "./timers.mjs"

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
	languageOptions: { parser: tseslint.parser, ecmaVersion: "latest", sourceType: "module" },
})

ruleTester.run("no-raw-timer", timersPlugin.rules["no-raw-timer"], {
	valid: [
		"import { delay } from '@/core/lib/timing/timing'\nexport const p = delay(1000)",
		"const setTimeout = (f: () => void) => f()\nsetTimeout(() => {})",
		"type T = ReturnType<typeof setTimeout>",
		"export const n = clock.setTimeout",
		// A local named like a global object is not the global.
		"export const f = (window: { setTimeout(f: () => void): void }) => window.setTimeout(() => {})",
		"export function g(self: { setInterval(f: () => void, ms: number): void }) { self.setInterval(() => {}, 10) }",
	],
	invalid: [
		{
			code: "setTimeout(() => {}, 1000)",
			errors: [{ messageId: "raw", data: { name: "setTimeout" } }],
		},
		{
			code: "setInterval(tick, 15000)",
			errors: [{ messageId: "raw", data: { name: "setInterval" } }],
		},
		{
			code: "requestAnimationFrame(draw)",
			errors: [{ messageId: "raw", data: { name: "requestAnimationFrame" } }],
		},
		{
			code: "requestIdleCallback(work)",
			errors: [{ messageId: "raw", data: { name: "requestIdleCallback" } }],
		},
		{
			code: "window.setTimeout(f, 10)",
			errors: [{ messageId: "raw", data: { name: "setTimeout" } }],
		},
		{
			code: "globalThis['setInterval'](f, 10)",
			errors: [{ messageId: "raw", data: { name: "setInterval" } }],
		},
		{
			code: "const { setTimeout: later } = window\nlater(f, 10)",
			errors: [{ messageId: "raw", data: { name: "setTimeout" } }],
		},
		{
			code: "export const t = setTimeout",
			errors: [{ messageId: "raw", data: { name: "setTimeout" } }],
		},
		{ code: "setImmediate(f)", errors: [{ messageId: "raw", data: { name: "setImmediate" } }] },
		{
			code: "import { setTimeout as later } from 'node:timers'\nlater(f, 0)",
			errors: [{ messageId: "raw", data: { name: "node:timers" } }],
		},
		{
			code: "import { setTimeout as sleep } from 'timers/promises'\nawait sleep(10)",
			errors: [{ messageId: "raw", data: { name: "timers/promises" } }],
		},
	],
})

ruleTester.run("no-zero-delay", timersPlugin.rules["no-zero-delay"], {
	valid: [
		"setTimeout(f, 1000)",
		"setTimeout(f, ms)",
		"window.setTimeout(f, 16)",
		"const setTimeout = (f: () => void) => f()\nsetTimeout(f)",
		"export const run = (args: [() => void, number]) => setTimeout(...args)",
		"export const f = (window: { setTimeout(f: () => void): void }) => window.setTimeout(() => {})",
	],
	invalid: [
		{ code: "setTimeout(f)", errors: [{ messageId: "zero" }] },
		{ code: "setTimeout(f, 0)", errors: [{ messageId: "zero" }] },
		{ code: "setTimeout(() => {}, -0)", errors: [{ messageId: "zero" }] },
		{ code: "window.setTimeout(f, 0)", errors: [{ messageId: "zero" }] },
		{ code: "globalThis.setTimeout(f)", errors: [{ messageId: "zero" }] },
		{ code: "setInterval(f, 0)", errors: [{ messageId: "zero" }] },
		{ code: "setTimeout(f, null)", errors: [{ messageId: "zero" }] },
		{ code: "setTimeout(f, undefined)", errors: [{ messageId: "zero" }] },
		{ code: "setTimeout(f, '0')", errors: [{ messageId: "zero" }] },
	],
})

const root = path.join(import.meta.dirname, "../..")

/**
 * Lints `code` as if it lived at `file`, with apps/web's real config.
 * @param {string} file @param {string} code
 */
async function timerErrors(file, code) {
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
		"the fixture must parse, so a count of 0 means the rules stayed quiet"
	)
	return result.messages.filter(m => m.ruleId?.startsWith("timers/"))
}

const RAW = "export const t = (f: () => void) => setTimeout(f, 1000)\n"
const ZERO = "export const t = (f: () => void) => setTimeout(f, 0)\n"

void describe("apps/web: timers", () => {
	void it("a raw timer errors in features/, pointing at the timing helpers", async () => {
		const found = await timerErrors("apps/web/features/pwa/lib/sw-reload.ts", RAW)
		assert.equal(found.length, 1)
		const message = found[0]?.message ?? ""
		for (const part of [
			"core/lib/timing",
			"core/hooks/use-timeout",
			"delay()",
			"useTimeout()",
			"withTimeout()",
		]) {
			assert.ok(message.includes(part), `message should mention ${part}: ${message}`)
		}
	})

	void it("a raw timer errors in app/", async () => {
		const found = await timerErrors("apps/web/app/global-error.tsx", RAW)
		assert.deepEqual(
			found.map(m => m.ruleId),
			["timers/no-raw-timer"]
		)
	})

	for (const file of [
		"apps/web/core/hooks/use-mobile.ts",
		"apps/web/core/lib/utils.ts",
		"apps/web/services/tanstack-query/persisted-cache-restore.ts",
	]) {
		void it(`a raw timer with a delay stays allowed in ${file.split("/").slice(2, 4).join("/")}`, async () => {
			assert.equal((await timerErrors(file, RAW)).length, 0)
		})

		void it(`a zero-delay timer errors in ${file.split("/").slice(2, 4).join("/")}`, async () => {
			const found = await timerErrors(file, ZERO)
			assert.deepEqual(
				found.map(m => m.ruleId),
				["timers/no-zero-delay"]
			)
			assert.match(found[0]?.message ?? "", /ordering bug/)
			assert.match(found[0]?.message ?? "", /at (its|the) source/)
		})
	}

	void it("a zero-delay timer in features/ reports the zero delay too", async () => {
		const found = await timerErrors("apps/web/features/pwa/lib/sw-reload.ts", ZERO)
		assert.deepEqual(found.map(m => m.ruleId).sort(), [
			"timers/no-raw-timer",
			"timers/no-zero-delay",
		])
	})
})
