import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import * as path from "node:path"
import { after, describe, it } from "node:test"
import { ESLint, RuleTester } from "eslint"
import tseslint from "typescript-eslint"

import { ACCESS_MARKER_OPTIONS, accessMarkerPlugin } from "./access-marker.mjs"
import { apiConfig } from "./nest.mjs"

// RuleTester calls describe/it; route them to node:test.
RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
	languageOptions: { parser: tseslint.parser, ecmaVersion: "latest", sourceType: "module" },
})

const rule = accessMarkerPlugin.rules["require-access-marker"]

/** @param {string} body @param {string} [classDecorators] */
const controller = (body, classDecorators = "") => `
import { Controller, Get, Post } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { AllowAnonymous, OptionalAuth } from "@thallesp/nestjs-better-auth"
import { Authenticated } from "@/shared/decorators/authenticated.decorator"
import { RequirePermissions } from "@/shared/decorators/require-permissions.decorator"

${classDecorators}
@Controller()
export class ThingsController {
${body}
}
`

void describe("require-access-marker", () => {
	void it("names the four markers in its message", () => {
		assert.match(
			ACCESS_MARKER_OPTIONS,
			/@RequirePermissions\("resource:action"\).*@Authenticated\(\).*@OptionalAuth\(\).*@AllowAnonymous\(\)/
		)
	})

	ruleTester.run("require-access-marker", rule, {
		valid: [
			controller(`	@RequirePermissions("users:read")\n	@Implement(c.list)\n	list() {}`),
			controller(`	@Authenticated()\n	@Implement(c.me)\n	me() {}`),
			controller(`	@OptionalAuth()\n	@Implement(c.submit)\n	submit() {}`),
			controller(`	@AllowAnonymous()\n	@Get("health")\n	health() {}`),
			// The controller's marker applies to a handler without its own.
			controller(`	@Implement(c.list)\n	list() {}`, "@Authenticated()"),
			// The handler's marker overrides the controller's.
			controller(
				`	@AllowAnonymous()\n	@Post("ping")\n	ping() {}`,
				'@RequirePermissions("users:read")'
			),
			// Not a route: helper methods need no marker.
			controller(`	private helper() {}`),
			// An aliased import still counts as the marker it names.
			`import { AllowAnonymous as Open } from "@thallesp/nestjs-better-auth"
			import { Get } from "@nestjs/common"
			class C { @Open() @Get() a() {} }`,
		],
		invalid: [
			{
				code: controller(`	@Implement(c.permissions)\n	getPermissions() {}`),
				errors: [{ messageId: "missing", data: { name: "getPermissions" } }],
			},
			{
				code: controller(`	@Get("x")\n	@Post("y")\n	twoVerbs() {}`),
				errors: [{ messageId: "missing" }],
			},
			{
				code: controller(`	@Authenticated()\n	@AllowAnonymous()\n	@Implement(c.x)\n	x() {}`),
				errors: [{ messageId: "multiple", data: { name: "x", count: "2" } }],
			},
			...["", '""', "...[]", '"users:read", ""'].map(args => ({
				code: controller(`	@RequirePermissions(${args})\n	@Implement(c.x)\n	x() {}`),
				errors: [{ messageId: "emptyPermissions" }],
			})),
			{
				// Two markers on the controller and none on the handler.
				code: controller(`	@Implement(c.x)\n	x() {}`, "@Authenticated()\n@OptionalAuth()"),
				errors: [{ messageId: "multiple" }],
			},
			...["Put", "Patch", "Delete"].map(verb => ({
				code: `import { ${verb} } from "@nestjs/common"\nclass C { @${verb}() a() {} }`,
				errors: [{ messageId: "missing" }],
			})),
		],
	})
})

void describe("library permission decorators are banned in the backend preset", () => {
	const dir = mkdtempSync(path.join(tmpdir(), "access-marker-"))
	after(() => rmSync(dir, { recursive: true, force: true }))

	/** @param {string} source */
	async function lint(source) {
		const file = path.join(dir, "probe.js")
		writeFileSync(file, source)
		const eslint = new ESLint({
			cwd: dir,
			overrideConfigFile: true,
			overrideConfig: [
				...apiConfig,
				// Untyped probe file: switch off only the rules that need type info.
				{ files: ["**/*.js"], ...tseslint.configs.disableTypeChecked },
			],
		})
		const [result] = await eslint.lintFiles([file])
		assert.ok(result)
		return result.messages.filter(m => m.ruleId === "no-restricted-imports")
	}

	for (const name of ["Roles", "OrgRoles", "UserHasPermission", "MemberHasPermission"]) {
		void it(`rejects ${name} and points to @RequirePermissions`, async () => {
			const [message, ...rest] = await lint(
				`import { ${name} } from "@thallesp/nestjs-better-auth"\nexport { ${name} }\n`
			)
			assert.equal(rest.length, 0)
			assert.ok(message, `expected ${name} to be rejected`)
			assert.equal(message.severity, 2)
			assert.match(message.message, /@RequirePermissions\("resource:action"\)/)
		})
	}

	/** @type {Array<[string, string]>} */
	const aliases = [
		["Public", "@AllowAnonymous()"],
		["Optional", "@OptionalAuth()"],
	]
	for (const [name, replacement] of aliases) {
		void it(`rejects the ${name} alias and points to ${replacement}`, async () => {
			const [message] = await lint(
				`import { ${name} } from "@thallesp/nestjs-better-auth"\nexport { ${name} }\n`
			)
			assert.ok(message, `expected ${name} to be rejected`)
			assert.ok(message.message.includes(replacement))
		})
	}

	void it("allows the markers and Session", async () => {
		const messages = await lint(
			`import { AllowAnonymous, OptionalAuth, Session } from "@thallesp/nestjs-better-auth"\nexport { AllowAnonymous, OptionalAuth, Session }\n`
		)
		assert.deepEqual(messages, [])
	})

	void it("rejects a namespace import, which would reach the banned names", async () => {
		const messages = await lint(
			`import * as auth from "@thallesp/nestjs-better-auth"\nexport { auth }\n`
		)
		assert.ok(messages.length > 0)
	})
})

void describe("the backend preset applies the marker rule to app code only", () => {
	const dir = mkdtempSync(path.join(tmpdir(), "access-marker-scope-"))
	after(() => rmSync(dir, { recursive: true, force: true }))
	const source = `import { Get } from "@nestjs/common"\nexport class C {\n\t@Get()\n\tread() {}\n}\n`

	/** @param {string} name */
	async function ruleIds(name) {
		const file = path.join(dir, name)
		writeFileSync(file, source)
		const eslint = new ESLint({
			cwd: dir,
			overrideConfigFile: true,
			overrideConfig: [
				...apiConfig,
				{ files: ["**/*.ts"], ...tseslint.configs.disableTypeChecked },
			],
		})
		const [result] = await eslint.lintFiles([file])
		assert.ok(result)
		return result.messages.map(m => m.ruleId)
	}

	void it("errors on an unmarked route in a controller file", async () => {
		assert.ok(
			(await ruleIds("things.controller.ts")).includes("access-marker/require-access-marker")
		)
	})

	void it("leaves a spec file's throwaway controller alone", async () => {
		assert.ok(
			!(await ruleIds("things.controller.spec.ts")).includes("access-marker/require-access-marker")
		)
	})
})
