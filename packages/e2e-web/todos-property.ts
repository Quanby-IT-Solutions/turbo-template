import { randomUUID } from "node:crypto"
import { expect, type Page, type Request } from "@playwright/test"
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
/** Long enough for a slow runner, short enough that a failure reports before the test times out. */
const WAIT = { timeout: 15_000 }
const TODO_PATH = /\/todos(?:\/\d+)?$/

type Todo = { title: string; done: boolean }

const field = (value: unknown, key: string): unknown =>
	typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined

/** This run's todos as the persisted query cache holds them. */
function persistedTodos(contents: string, prefix: string): string[] | null {
	for (const line of contents.split("\n")) {
		if (!line.startsWith("{")) continue
		const queries = field(field(JSON.parse(line), "clientState"), "queries")
		if (!Array.isArray(queries)) continue
		for (const query of queries as unknown[]) {
			const key = field(query, "queryKey")
			// The persister wraps query data as `{ json }`.
			const data = field(field(field(query, "state"), "data"), "json")
			if (!Array.isArray(key) || key[0] !== "todos" || !Array.isArray(data)) continue
			return (data as unknown[])
				.filter(todo => String(field(todo, "title")).startsWith(`${prefix}-`))
				.map(todo => `${String(field(todo, "completed"))} ${String(field(todo, "title"))}`)
				.sort()
		}
	}
	return null
}

/** Drives /todos through one action sequence, checking the invariants after every step. */
export async function runTodoActions(page: Page, actions: readonly TodoAction[]) {
	const prefix = `prop-${randomUUID().slice(0, 8)}`
	const model: Todo[] = []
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
				r => r.request().method() === method && TODO_PATH.test(new URL(r.url()).pathname),
				WAIT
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
			page.getByRole("button", { name: `Delete ${todo.title}`, exact: true }).click(WAIT)
		)
		model.splice(model.indexOf(todo), 1)
	}

	async function rejectedAdd() {
		const refuse = /\/todos$/
		// The sync-failure alert outlives its mutation, so start from a page without one.
		await reload()
		// Any alert with text: the route announcer is an empty one.
		const alert = page.getByRole("alert").filter({ hasText: /\S/ })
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
		await add.click(WAIT)
		await expect(alert.first()).toBeVisible()
		await page.unroute(refuse)
		rejecting = false
	}

	/** The persisted cache is throttled, so a reload is only fair once it has caught up. */
	async function reload() {
		await persisted(page)
		const expected = model.map(todo => `${todo.done} ${todo.title}`).sort()
		await expect
			.poll(async () => persistedTodos((await snapshot(page)).contents, prefix), WAIT)
			.toEqual(expected)
		await page.reload()
	}

	async function check(step: string) {
		await expect(rows, `${step}: rows equal created minus deleted`).toHaveCount(model.length)
		for (const todo of model) {
			await expect(toggleOf(todo), step).toBeChecked({ checked: todo.done })
		}
		expect(consoleErrors, `${step}: console errors`).toEqual([])
	}

	async function perform(next: TodoAction) {
		switch (next.kind) {
			case "add": {
				const todo = { title: `${prefix}-${++created} ${next.noise}`.trim(), done: false }
				await field.fill(todo.title)
				await mutate("POST", () => add.click(WAIT))
				model.push(todo)
				await expect(toggleOf(todo)).toBeEnabled()
				return
			}
			case "addBlank": {
				const posted: string[] = []
				const record = (request: Request) => {
					if (request.method() === "POST" && TODO_PATH.test(new URL(request.url()).pathname))
						posted.push(request.url())
				}
				page.on("request", record)
				await field.fill(next.blank)
				await add.click(WAIT)
				// Submitting is synchronous, so a request the form was going to send has left by the next frame.
				await page.evaluate(() => new Promise(requestAnimationFrame))
				page.off("request", record)
				expect(posted, "a blank title must not be sent").toEqual([])
				return
			}
			case "toggle": {
				const todo = model[next.pick % model.length]
				if (!todo) return
				await mutate("PUT", () => toggleOf(todo).click(WAIT))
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
			await perform(next)
			await check(`step ${index + 1} ${next.kind}`)
		}
		// A last reload also catches errors logged after their step was checked.
		await reload()
		await check("after a final reload")
	} finally {
		page.off("console", onConsole)
		page.off("pageerror", onPageError)
		await page.unroute(/\/todos$/)
		for (const todo of [...model]) await remove(todo).catch(() => {})
	}
}
