import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import * as path from "node:path"
import { describe, it } from "node:test"

import { BACKEND_ENV_EXCEPTIONS, processEnvReads } from "./env-access.mjs"

const root = path.join(import.meta.dirname, "../..")

/**
 * Lints `code` as if it lived at `file`, with apps/backend's real config.
 * @param {string} file @param {string} code
 */
async function envErrors(file, code) {
	const { ESLint } = await import("eslint")
	const eslint = new ESLint({
		cwd: path.join(root, "apps/backend"),
		flags: ["unstable_native_nodejs_ts_config"],
	})
	const [result] = await eslint.lintText(code, { filePath: path.join(root, file) })
	assert.ok(result)
	assert.equal(result.messages.filter(m => m.ruleId === null).length, 0, "the fixture must parse")
	return result.messages.filter(m => m.ruleId === "no-restricted-properties")
}

void describe("apps/backend: process.env goes through the validated config", () => {
	for (const code of [
		"export const port = process.env.PORT\n",
		"export const e = process.env\n",
		"const { env } = process\nexport const p = env.PORT\n",
		'export const p = process["env"]\n',
		"export const p = globalThis.process.env.PORT\n",
	]) {
		void it(`errors on \`${code.trim().split("\n")[0]}\`, naming the config`, async () => {
			const found = await envErrors("apps/backend/src/modules/v1/health/health.service.ts", code)
			assert.equal(found.length, 1)
			assert.match(found[0]?.message ?? "", /@\/config\/env\.config/)
			assert.match(found[0]?.message ?? "", /readBootEnv/)
		})
	}

	void it("errors on importing env from node:process, keeping the auth-decorator bans", async () => {
		const { ESLint } = await import("eslint")
		const eslint = new ESLint({
			cwd: path.join(root, "apps/backend"),
			flags: ["unstable_native_nodejs_ts_config"],
		})
		const file = path.join(root, "apps/backend/src/modules/v1/health/health.service.ts")
		for (const code of [
			'import { env } from "node:process"\nexport const p = env.PORT\n',
			'import * as nodeProcess from "node:process"\nexport const p = nodeProcess\n',
			'import { Roles } from "@thallesp/nestjs-better-auth"\nexport const r = Roles\n',
		]) {
			const [result] = await eslint.lintText(code, { filePath: file })
			const found = (result?.messages ?? []).filter(m => m.ruleId === "no-restricted-imports")
			assert.equal(found.length, 1, code)
		}
	})

	void it("errors in the early-boot files too: they read through readBootEnv", async () => {
		for (const file of [
			"apps/backend/src/instrument.ts",
			"apps/backend/src/telemetry.ts",
			"apps/backend/src/main.ts",
		]) {
			const found = await envErrors(file, "export const d = process.env.SENTRY_DSN\n")
			assert.equal(found.length, 1, file)
		}
	})

	void it("allows the listed exceptions: the boot snapshot and specs", async () => {
		const code = "export const d = process.env.SENTRY_DSN\n"
		assert.equal((await envErrors("apps/backend/src/config/boot-env.ts", code)).length, 0)
		assert.equal(
			(await envErrors("apps/backend/src/app.module.logger-route.spec.ts", code)).length,
			0
		)
	})

	void it("lists exactly the exceptions the docs name", () => {
		assert.deepEqual(BACKEND_ENV_EXCEPTIONS, [
			"src/config/env.config.ts",
			"src/config/boot-env.ts",
			"**/*.spec.ts",
			"**/*.e2e-spec.ts",
		])
	})
})

void describe("processEnvReads (the structural detector)", () => {
	/** @param {string} code */
	const reads = async code => {
		const { parse } = await import("@typescript-eslint/parser")
		return processEnvReads(parse(code, { loc: true })).length
	}
	void it("finds every form the lint rule covers, and the bypasses it bans", async () => {
		for (const code of [
			"export const a = process.env.X",
			"export const a = process?.env.X",
			'export const a = process["env"].X',
			"export const a = process[`env`].X",
			"const { env } = process",
			"const { env: e = {} } = process",
			"let env; ({ env } = process)",
			"export const a = globalThis.process.env.X",
			'import { env } from "node:process"',
			'import * as p from "node:process"',
			'import { env as e } from "process"',
		]) {
			assert.equal(await reads(code), 1, code)
		}
	})
	void it("ignores other process properties", async () => {
		for (const code of [
			"const { argv } = process",
			"export const c = process.cwd()",
			'import { argv } from "node:process"',
			"export const e = config.env",
		]) {
			assert.equal(await reads(code), 0, code)
		}
	})
})

void describe("structural check: no process.env outside the exceptions, including files lint ignores", () => {
	void it("finds none in apps/backend/src (the preset ignores **/*.config.*, this does not)", async () => {
		const { parse } = await import("@typescript-eslint/parser")
		const files = execFileSync("git", ["ls-files", "apps/backend/src"], {
			cwd: root,
			encoding: "utf8",
		})
			.split("\n")
			.filter(file => file.endsWith(".ts"))
			.filter(file => !/\.(spec|e2e-spec)\.ts$/.test(file))
			.filter(
				file => !["src/config/env.config.ts", "src/config/boot-env.ts"].some(x => file.endsWith(x))
			)
		assert.ok(files.length > 50, `expected the backend sources, found ${files.length}`)
		const offenders = files.flatMap(file =>
			processEnvReads(parse(readFileSync(path.join(root, file), "utf8"), { loc: true })).map(
				line => `${file}:${line}`
			)
		)
		assert.deepEqual(offenders, [])
	})
})
