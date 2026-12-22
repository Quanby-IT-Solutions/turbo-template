import assert from "node:assert/strict"
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { after, describe, it } from "node:test"
import { pathToFileURL } from "node:url"

import { applyPlan, moduleNames, planModule, validateModuleName } from "./module-plan.ts"

const root = path.join(import.meta.dirname, "../..")

function createFixtureRoot(): string {
	const dir = mkdtempSync(path.join(tmpdir(), "gen-module-fixture-"))
	cpSync(
		path.join(root, "turbo/generators/templates"),
		path.join(dir, "turbo/generators/templates"),
		{
			recursive: true,
		}
	)
	const files: Record<string, string> = {
		"apps/backend/src/modules/v1/v1.module.ts": `import { Module } from "@nestjs/common"
import { RbacAdminModule } from "./rbac/rbac.module"

@Module({
	imports: [
		RbacAdminModule,
	],
})
export class V1Module {}
`,
		"packages/contracts/src/modules/v1/v1.contract.ts": `import { oc } from "@orpc/contract"

/**
 * V1 contract router
 */
export const v1Contract = oc.router({
})
`,
		"packages/db/src/schema.ts": `import { defineRelations } from "drizzle-orm"
import { index, primaryKey } from "drizzle-orm/pg-core"
import { createTable } from "./utils/table.js"

export const users = createTable("users", () => ({}))
export const relations = defineRelations({}, r => ({}))
export const schema = Object.assign(
	{
		users,
	},
	relations
)
`,
		"packages/e2e-web/feature-map.ts": `export const featureMap: readonly FeatureMapEntry[] = [
	{ id: "existing-journey" },
]
`,
	}
	for (const [file, content] of Object.entries(files)) {
		mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
		writeFileSync(path.join(dir, file), content)
	}
	return dir
}

const fixtureRoot = createFixtureRoot()
after(() => rmSync(fixtureRoot, { recursive: true, force: true }))

void describe("moduleNames", () => {
	void it("derives every casing from a kebab-case name", () => {
		assert.deepEqual(moduleNames("widget-notes"), {
			kebab: "widget-notes",
			camel: "widgetNotes",
			pascal: "WidgetNotes",
			snake: "widget_notes",
			title: "Widget notes",
		})
	})
})

void describe("validateModuleName", () => {
	void it("accepts a new kebab-case name", () => {
		assert.equal(validateModuleName("widget-notes", fixtureRoot), true)
	})

	void it("rejects names that are not kebab-case", () => {
		for (const bad of [
			"",
			"Widgets",
			"widget_notes",
			"widget notes",
			"-widgets",
			"widgets-",
			"2fa",
		]) {
			assert.match(String(validateModuleName(bad, root)), /kebab-case/, bad)
		}
	})

	void it("rejects a name that already exists as a module, contract, feature or table", () => {
		mkdirSync(path.join(fixtureRoot, "apps/backend/src/modules/v1/feature-map"), {
			recursive: true,
		})
		assert.match(String(validateModuleName("feature-map", fixtureRoot)), /already exists/)
	})

	void it("rejects an existing journey ID even when no matching module exists", () => {
		assert.throws(
			() => planModule("existing-journey", fixtureRoot),
			/already exists: .*feature-map\.ts/
		)
	})

	void it("rejects names that collide with template bindings or TypeScript keywords", () => {
		for (const name of [
			"class",
			"index",
			"create-table",
			"db",
			"author-id",
			"row",
			"payload",
			"rbac-admin",
			"docs",
			"v1",
		]) {
			assert.match(String(validateModuleName(name, fixtureRoot)), /reserved|conflict/i, name)
		}
	})
})

void describe("planModule", () => {
	const plan = planModule("widget-notes", fixtureRoot)

	void it("creates the full vertical slice", () => {
		assert.deepEqual(plan.files.map(f => f.path).sort(), [
			"apps/backend/src/modules/v1/widget-notes/widget-notes.controller.spec.ts",
			"apps/backend/src/modules/v1/widget-notes/widget-notes.controller.ts",
			"apps/backend/src/modules/v1/widget-notes/widget-notes.module.ts",
			"apps/backend/src/modules/v1/widget-notes/widget-notes.service.spec.ts",
			"apps/backend/src/modules/v1/widget-notes/widget-notes.service.ts",
			"apps/web/features/widget-notes/api/widget-notes.hooks.test.tsx",
			"apps/web/features/widget-notes/api/widget-notes.hooks.ts",
			"apps/web/features/widget-notes/components/widget-notes-view.test.tsx",
			"apps/web/features/widget-notes/components/widget-notes-view.tsx",
			"packages/contracts/src/modules/v1/widget-notes/widget-notes.contract.ts",
			"packages/contracts/src/modules/v1/widget-notes/widget-notes.schema.test.ts",
			"packages/contracts/src/modules/v1/widget-notes/widget-notes.schema.ts",
		])
	})

	void it("registers the contract, Nest module, table and feature", () => {
		assert.deepEqual([...new Set(plan.edits.map(e => e.path))].sort(), [
			"apps/backend/src/modules/v1/v1.module.ts",
			"packages/contracts/src/modules/v1/v1.contract.ts",
			"packages/db/src/schema.ts",
			"packages/e2e-web/feature-map.ts",
		])
	})

	void it("adds the generated table to the Drizzle client schema object", () => {
		const schemaEdits = plan.edits
			.filter(edit => edit.path === "packages/db/src/schema.ts")
			.map(edit => edit.insert)
		assert.match(schemaEdits.join("\n"), /widgetNotes,/)
	})

	void it("leaves no template placeholder unfilled", () => {
		for (const file of plan.files) assert.doesNotMatch(file.content, /\{\{|\}\}/, file.path)
		for (const edit of plan.edits) assert.doesNotMatch(edit.insert, /\{\{|\}\}/, edit.path)
	})
})

void describe("applyPlan", () => {
	void it("adds an authenticated stub with unfinished coverage and preserves existing journeys", async () => {
		const dir = createFixtureRoot()
		try {
			applyPlan(planModule("widget-notes", dir), dir)
			const map = pathToFileURL(path.join(dir, "packages/e2e-web/feature-map.ts"))
			const { featureMap } = await import(map.href)
			assert.deepEqual(featureMap, [
				{
					id: "widget-notes",
					name: "Widget notes",
					routes: [],
					access: "authenticated",
					steps: [],
					spec: "",
					critical: false,
				},
				{ id: "existing-journey" },
			])
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	})

	void it("writes the files, applies each edit at its anchor, and refuses to overwrite", () => {
		const dir = createFixtureRoot()
		try {
			const plan = planModule("widget-notes", dir)
			applyPlan(plan, dir)
			for (const file of plan.files)
				assert.equal(readFileSync(path.join(dir, file.path), "utf8"), file.content)
			assert.match(
				readFileSync(path.join(dir, "apps/backend/src/modules/v1/v1.module.ts"), "utf8"),
				/WidgetNotesModule,\n/
			)
			assert.match(
				readFileSync(path.join(dir, "packages/contracts/src/modules/v1/v1.contract.ts"), "utf8"),
				/widgetNotes: widgetNotesContract,/
			)
			assert.match(
				readFileSync(path.join(dir, "packages/db/src/schema.ts"), "utf8"),
				/export const widgetNotes = createTable\(\s*"widget_notes"/
			)
			assert.match(
				readFileSync(path.join(dir, "packages/db/src/schema.ts"), "utf8"),
				/schema = Object\.assign\([\s\S]*?\{[\s\S]*?widgetNotes,/
			)
			assert.throws(() => applyPlan(plan, dir), /already exists/)
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	})
})
