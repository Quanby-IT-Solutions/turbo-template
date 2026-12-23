import { randomUUID } from "node:crypto"
import { expect, type Page } from "@playwright/test"
import * as fc from "fast-check"

import { E2E_STRICT_THROTTLE_LIMIT } from "./backend-throttle.ts"
import { persisted, snapshot } from "./proof/advanced-storage.ts"

export type TodoAction =
	| { kind: "add"; noise: string }
	| { kind: "addBlank"; blank: string }
	| { kind: "toggle"; pick: number }
	| { kind: "remove"; pick: number }
	| { kind: "reload" }
	| { kind: "rejectedAdd" }

const action: fc.Arbitrary<TodoAction> = fc.oneof(
	{
		weight: 4,
		arbitrary: fc.record({
			kind: fc.constant("add" as const),
			noise: fc.string({
				unit: fc.constantFrom("a", "é", "日", "😀", " ", "<", "&", '"', "'", "\\"),
				maxLength: 12,
			}),
		}),
	},
	{
		weight: 1,
		arbitrary: fc.record({
			kind: fc.constant("addBlank" as const),
			blank: fc.constantFrom("", " ", "     "),
		}),
	},
	{ weight: 2, arbitrary: fc.record({ kind: fc.constant("toggle" as const), pick: fc.nat(20) }) },
	{ weight: 2, arbitrary: fc.record({ kind: fc.constant("remove" as const), pick: fc.nat(20) }) },
	{ weight: 1, arbitrary: fc.constant({ kind: "reload" as const }) },
	{ weight: 1, arbitrary: fc.constant({ kind: "rejectedAdd" as const }) }
)

export const todoActions = fc.array(action, { minLength: 1, maxLength: 8 })

/** Every action kind once, so no seed can leave one out. */
export const everyTodoAction: TodoAction[] = [
	{ kind: "add", noise: ' é日😀 <&"' },
	{ kind: "add", noise: "" },
	{ kind: "addBlank", blank: "   " },
	{ kind: "toggle", pick: 0 },
	{ kind: "reload" },
	{ kind: "rejectedAdd" },
	{ kind: "remove", pick: 0 },
	{ kind: "reload" },
]

const REJECTION = "Rejected by the property test"
const TODO_PATH = /\/todos(?:\/\d+)?$/

type Todo = { marker: string; title: string; done: boolean }

/** Drives /todos through one action sequence, checking the invariants after every step. */
export async function runTodoActions(page: Page, actions: readonly TodoAction[]) {
	const prefix = `prop-${randomUUID().slice(0, 8)}`
	const model: Todo[] = []
	const removed: string[] = []
	const consoleErrors: string[] = []
	let created = 0
	let rejecting = false

	const onConsole = (message: { type: () => string; text: () => string }) => {
		if (message.type() !== "error") return
		// The browser logs the request this test refuses on purpose.
		if (rejecting && message.text().includes("403")) return
		consoleErrors.push(message.text())
	}
	const onPageError = (error: Error) => consoleErrors.push(error.message)
	page.on("console", onConsole)
	page.on("pageerror", onPageError)

	const field = page.getByRole("textbox", { name: "New todo title" })
	const add = page.getByRole("button", { name: /^add$/i })
	const rows = page.getByRole("checkbox", { name: new RegExp(`^Toggle ${prefix}-`) })
	const toggleOf = (todo: Todo) =>
		page.getByRole("checkbox", { name: `Toggle ${todo.title}`, exact: true })

	async function mutate(method: string, act: () => Promise<void>) {
		const [response] = await Promise.all([
			page.waitForResponse(
				r => r.request().method() === method && TODO_PATH.test(new URL(r.url()).pathname)
			),
			act(),
		])
		const hint =
			response.status() === 429
				? `; start the backend with THROTTLE_STRICT_LIMIT=${E2E_STRICT_THROTTLE_LIMIT}`
				: ""
		expect(response.ok(), `${method} ${response.status()}${hint}`).toBe(true)
	}

	async function remove(todo: Todo) {
		await mutate("DELETE", () =>
			page.getByRole("button", { name: `Delete ${todo.title}`, exact: true }).click()
		)
		model.splice(model.indexOf(todo), 1)
		removed.push(todo.marker)
	}

	async function rejectedAdd() {
		const refuse = /\/todos$/
		// The sync-failure alert outlives its mutation, so start from a page without one.
		await reload()
		const alert = page.getByRole("alert").filter({ hasText: /session expired/i })
		await expect(field).toBeEnabled()
		await expect(alert).toHaveCount(0)
		rejecting = true
		await page.route(refuse, route =>
			route.request().method() === "POST"
				? route.fulfill({
						status: 403,
						headers: {
							"access-control-allow-origin": new URL(page.url()).origin,
							"access-control-allow-credentials": "true",
						},
						json: { message: REJECTION },
					})
				: route.fallback()
		)
		await field.fill(`${prefix}-rejected`)
		await add.click()
		await expect(alert).toBeVisible()
		await page.unroute(refuse)
		rejecting = false
	}

	/** The persisted cache is throttled, so a reload is only fair once it has caught up. */
	async function reload() {
		for (const todo of model) await persisted(page, todo.marker)
		await expect
			.poll(async () => {
				const { contents } = await snapshot(page)
				return removed.filter(marker => contents.includes(`${marker} `))
			})
			.toEqual([])
		await page.reload()
	}

	async function perform(next: TodoAction) {
		switch (next.kind) {
			case "add": {
				const marker = `${prefix}-${++created}`
				const todo = { marker, title: `${marker} ${next.noise}`.trim(), done: false }
				await field.fill(todo.title)
				await mutate("POST", () => add.click())
				model.push(todo)
				await expect(toggleOf(todo)).toBeEnabled()
				return
			}
			case "addBlank":
				await field.fill(next.blank)
				await add.click()
				return
			case "toggle": {
				const todo = model[next.pick % model.length]
				if (!todo) return
				await mutate("PUT", () => toggleOf(todo).click())
				todo.done = !todo.done
				return
			}
			case "remove": {
				const todo = model[next.pick % model.length]
				if (todo) await remove(todo)
				return
			}
			case "reload":
				return reload()
			case "rejectedAdd":
				return rejectedAdd()
		}
	}

	try {
		for (const [index, next] of actions.entries()) {
			const step = `step ${index + 1} ${next.kind}`
			await perform(next)
			await expect(rows, `${step}: rows equal created minus deleted`).toHaveCount(model.length)
			for (const todo of model) {
				await expect(toggleOf(todo), step).toBeChecked({ checked: todo.done })
			}
			expect(consoleErrors, `${step}: console errors`).toEqual([])
		}
	} finally {
		page.off("console", onConsole)
		page.off("pageerror", onPageError)
		await page.unroute(/\/todos$/)
		for (const todo of [...model]) await remove(todo).catch(() => {})
	}
}
