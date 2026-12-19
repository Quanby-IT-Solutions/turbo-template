import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import * as path from "node:path"
import { after, before, describe, it } from "node:test"
import { ESLint } from "eslint"

import { apiConfig } from "./nest.mjs"
import { appConfig } from "./next.mjs"
import { packageConfig } from "./pkg.mjs"
import {
	ANY_GUIDANCE,
	TYPE_SAFETY_TEST_ALLOWLIST,
	typeSafetyRules,
	typeSafetyTestAllowlist,
} from "./type-safety.mjs"

const REPO_ROOT = path.resolve(import.meta.dirname, "../..")
const REQUIRED_ERRORS = Object.keys(typeSafetyRules)
const PRESETS = { nest: apiConfig, next: appConfig, pkg: packageConfig }

/** @param {unknown} entry */
function severity(entry) {
	const level = Array.isArray(entry) ? entry[0] : entry
	return level === "error" || level === 2 ? 2 : level === "warn" || level === 1 ? 1 : 0
}

/** @param {ESLint} eslint @param {string} file */
async function rulesFor(eslint, file) {
	/** @type {{ rules: Record<string, unknown> }} */
	const config = await eslint.calculateConfigForFile(file)
	return config.rules
}

let dir = ""

before(() => {
	dir = mkdtempSync(path.join(tmpdir(), "type-safety-"))
	writeFileSync(
		path.join(dir, "tsconfig.json"),
		JSON.stringify({
			compilerOptions: {
				strict: true,
				target: "es2022",
				module: "esnext",
				moduleResolution: "bundler",
			},
			include: ["**/*.ts"],
		})
	)
	mkdirSync(path.join(dir, "src"))
	writeFileSync(
		path.join(dir, "src/product.ts"),
		"export function read(raw: any): string {\n\treturn String(raw)\n}\n"
	)
	writeFileSync(
		path.join(dir, "src/product.spec.ts"),
		"export function read(raw: any): string {\n\treturn String(raw)\n}\n"
	)
	writeFileSync(
		path.join(dir, "src/floating.ts"),
		"async function save(): Promise<void> {}\nexport function run(): void {\n\tsave()\n}\n"
	)
	writeFileSync(
		path.join(dir, "src/unsafe.ts"),
		[
			"function takes(id: string): string {",
			"\treturn id",
			"}",
			"export function demo(raw: string): string {",
			"\tconst data = JSON.parse(raw)",
			"\ttakes(JSON.parse(raw))",
			"\tJSON.parse(raw)()",
			"\tvoid (JSON.parse(raw) as { id: string }).id",
			"\tconsole.log(JSON.parse(raw).id, data)",
			"\treturn JSON.parse(raw)",
			"}",
			"",
		].join("\n")
	)
})

after(() => rmSync(dir, { recursive: true, force: true }))

describe("type-safety presets", () => {
	for (const [name, preset] of Object.entries(PRESETS)) {
		it(`${name} sets every type-safety rule to error`, async () => {
			const eslint = new ESLint({ cwd: dir, overrideConfigFile: true, overrideConfig: preset })
			const rules = await rulesFor(eslint, path.join(dir, "src/product.ts"))
			for (const rule of REQUIRED_ERRORS) {
				assert.equal(severity(rules[rule]), 2, `${name}: ${rule} must be error`)
			}
		})
	}

	it("the backend keeps every rule at error (no local downgrade)", async () => {
		const backend = path.join(REPO_ROOT, "apps/backend")
		const eslint = new ESLint({ cwd: backend, flags: ["unstable_native_nodejs_ts_config"] })
		const rules = await rulesFor(eslint, path.join(backend, "src/main.ts"))
		for (const rule of REQUIRED_ERRORS) {
			assert.equal(severity(rules[rule]), 2, `backend: ${rule} must be error`)
		}
	})
})

describe("type-safety findings", () => {
	/** @param {string} file */
	async function lint(file) {
		const eslint = new ESLint({ cwd: dir, overrideConfigFile: true, overrideConfig: packageConfig })
		const [result] = await eslint.lintFiles([path.join(dir, file)])
		assert.ok(result, `no lint result for ${file}`)
		return result.messages
	}

	it("an `any` in product code errors with a message that names the fix", async () => {
		const messages = await lint("src/product.ts")
		assert.ok(
			messages.some(m => m.ruleId === "@typescript-eslint/no-explicit-any" && m.severity === 2)
		)
		const guidance = messages.find(m => m.ruleId === "no-restricted-syntax")
		assert.ok(guidance, "expected the guidance message")
		assert.equal(guidance.severity, 2)
		assert.equal(guidance.message, ANY_GUIDANCE)
		assert.match(guidance.message, /Zod schema from `@repo\/contracts`/)
		assert.match(guidance.message, /`unknown` and narrow/)
	})

	it("an `any` in a test file still errors, without the product-code message", async () => {
		const messages = await lint("src/product.spec.ts")
		assert.ok(
			messages.some(m => m.ruleId === "@typescript-eslint/no-explicit-any" && m.severity === 2)
		)
		assert.ok(!messages.some(m => m.ruleId === "no-restricted-syntax"))
	})

	it("a floating promise errors", async () => {
		const messages = await lint("src/floating.ts")
		assert.ok(
			messages.some(m => m.ruleId === "@typescript-eslint/no-floating-promises" && m.severity === 2)
		)
	})

	it("each no-unsafe-* rule fires on an untyped JSON.parse result", async () => {
		const ids = new Set(
			(await lint("src/unsafe.ts")).filter(m => m.severity === 2).map(m => m.ruleId)
		)
		for (const rule of ["assignment", "argument", "call", "member-access", "return"]) {
			assert.ok(ids.has(`@typescript-eslint/no-unsafe-${rule}`), `expected no-unsafe-${rule}`)
		}
	})
})

describe("type-safety test allowlist", () => {
	for (const [workspace, entries] of Object.entries(TYPE_SAFETY_TEST_ALLOWLIST)) {
		it(`${workspace} entries are valid test files`, () => {
			const blocks = typeSafetyTestAllowlist(path.join(REPO_ROOT, workspace))
			assert.equal(blocks.length, entries.length)
		})
	}

	const fake = (/** @type {{ file: string, rules: string[], reason: string }} */ entry) => ({
		"tooling/eslint": [entry],
	})
	const here = import.meta.dirname

	it("rejects a product file", () => {
		assert.throws(
			() =>
				typeSafetyTestAllowlist(
					here,
					fake({ file: "type-safety.mjs", rules: ["no-unsafe-return"], reason: "x" })
				),
			/not a test file/
		)
	})

	it("rejects a missing file", () => {
		assert.throws(
			() =>
				typeSafetyTestAllowlist(
					here,
					fake({ file: "gone.spec.ts", rules: ["no-unsafe-return"], reason: "x" })
				),
			/does not exist/
		)
	})

	/** @param {{ file: string, rules: string[], reason: string }} entry */
	const inTemp = entry => ({ [path.relative(REPO_ROOT, dir).split(path.sep).join("/")]: [entry] })

	it("rejects an entry without a reason", () => {
		writeFileSync(path.join(dir, "kept.spec.ts"), "export {}\n")
		assert.throws(
			() =>
				typeSafetyTestAllowlist(
					dir,
					inTemp({ file: "kept.spec.ts", rules: ["no-unsafe-return"], reason: " " })
				),
			/needs a reason/
		)
	})

	it("rejects relaxing a rule outside the unsafe set", () => {
		writeFileSync(path.join(dir, "kept.spec.ts"), "export {}\n")
		assert.throws(
			() =>
				typeSafetyTestAllowlist(
					dir,
					inTemp({ file: "kept.spec.ts", rules: ["no-floating-promises"], reason: "x" })
				),
			/may only relax/
		)
	})

	it("turns off only the listed rules for a valid entry", () => {
		writeFileSync(path.join(dir, "kept.spec.ts"), "export {}\n")
		const [block] = typeSafetyTestAllowlist(
			dir,
			inTemp({ file: "kept.spec.ts", rules: ["no-unsafe-return"], reason: "x" })
		)
		assert.deepEqual(block, {
			files: ["kept.spec.ts"],
			rules: { "@typescript-eslint/no-unsafe-return": "off" },
		})
	})
})
