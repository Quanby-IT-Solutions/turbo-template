import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, it } from "node:test"

import { applyPlan, moduleNames, planModule, validateModuleName } from "./module-plan.ts"

const root = path.join(import.meta.dirname, "../..")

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
		assert.equal(validateModuleName("widget-notes", root), true)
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
		for (const taken of ["tickets", "todos", "health", "users"]) {
			assert.match(String(validateModuleName(taken, root)), /already exists/, taken)
		}
	})
})

void describe("planModule", () => {
	const plan = planModule("widget-notes", root)

	void it("creates the full vertical slice", () => {
		assert.deepEqual(plan.files.map(f => f.path).sort(), [
			"apps/backend/src/modules/v1/widget-notes/widget-notes.controller.spec.ts",
			"apps/backend/src/modules/v1/widget-notes/widget-notes.controller.ts",
			"apps/backend/src/modules/v1/widget-notes/widget-notes.module.ts",
			"apps/backend/src/modules/v1/widget-notes/widget-notes.service.spec.ts",
			"apps/backend/src/modules/v1/widget-notes/widget-notes.service.ts",
			"apps/web/features/widget-notes/api/widget-notes.hooks.ts",
			"apps/web/features/widget-notes/components/widget-notes-view.test.tsx",
			"apps/web/features/widget-notes/components/widget-notes-view.tsx",
			"packages/contracts/src/modules/v1/widget-notes/widget-notes.contract.ts",
			"packages/contracts/src/modules/v1/widget-notes/widget-notes.schema.test.ts",
			"packages/contracts/src/modules/v1/widget-notes/widget-notes.schema.ts",
		])
	})

	void it("registers the contract, the Nest module and the table", () => {
		assert.deepEqual([...new Set(plan.edits.map(e => e.path))].sort(), [
			"apps/backend/src/modules/v1/v1.module.ts",
			"packages/contracts/src/modules/v1/v1.contract.ts",
			"packages/db/src/schema.ts",
		])
	})

	void it("leaves no template placeholder unfilled", () => {
		for (const file of plan.files) assert.doesNotMatch(file.content, /\{\{|\}\}/, file.path)
		for (const edit of plan.edits) assert.doesNotMatch(edit.insert, /\{\{|\}\}/, edit.path)
	})

	void it("gives every controller handler an explicit access decorator", () => {
		const controller = plan.files.find(f => f.path.endsWith(".controller.ts"))?.content ?? ""
		const handlers = controller.match(/^\t@Implement\(/gm)?.length ?? 0
		const markers = controller.match(/^\t@Authenticated\(\)$/gm)?.length ?? 0
		assert.ok(handlers > 0)
		assert.equal(markers, handlers)
	})

	void it("scopes reads to the caller and makes the create idempotent", () => {
		const service = plan.files.find(f => f.path.endsWith(".service.ts"))?.content ?? ""
		assert.match(service, /where\(eq\(widgetNotes\.authorId, authorId\)\)/)
		const controller = plan.files.find(f => f.path.endsWith(".controller.ts"))?.content ?? ""
		assert.match(controller, /IdempotencyInterceptor/)
	})

	void it("reaches the backend through the typed client only", () => {
		const hooks = plan.files.find(f => f.path.endsWith(".hooks.ts"))?.content ?? ""
		assert.match(hooks, /api\.widgetNotes\.list\(\)/)
		assert.doesNotMatch(hooks, /fetch\(/)
	})
})

void describe("applyPlan", () => {
	void it("writes the files, applies each edit at its anchor, and refuses to overwrite", () => {
		const dir = mkdtempSync(path.join(tmpdir(), "gen-module-"))
		try {
			for (const file of [
				"apps/backend/src/modules/v1/v1.module.ts",
				"packages/contracts/src/modules/v1/v1.contract.ts",
				"packages/db/src/schema.ts",
			]) {
				mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
				writeFileSync(path.join(dir, file), readFileSync(path.join(root, file), "utf8"))
			}
			const plan = planModule("widget-notes", root)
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
			assert.throws(() => applyPlan(plan, dir), /already exists/)
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	})
})
