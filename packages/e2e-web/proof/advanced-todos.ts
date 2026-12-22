import { randomUUID } from "node:crypto"
import { expect, type Page } from "@playwright/test"

import { gotoAndSettle } from "../service-worker.ts"
import { persisted } from "./advanced-storage.ts"
import type { ProofJourney } from "./journey.ts"

const rows = (page: Page) => page.getByRole("checkbox", { name: /^Toggle / })
export async function count(page: Page) {
	await expect(rows(page).first().or(page.getByText("No todos yet"))).toBeVisible()
	return rows(page).count()
}

export async function todos(page: Page) {
	await gotoAndSettle(page, "/todos")
	await expect(page.getByRole("heading", { name: /todos \/ posts/i })).toBeVisible()
}

function freshTodo(page: Page) {
	const title = `Proof ${randomUUID()}`
	const toggle = page.getByRole("checkbox", { name: `Toggle ${title}`, exact: true })
	const remove = page.getByRole("button", { name: `Delete ${title}`, exact: true })
	async function mutate(method: string, click: () => Promise<void>) {
		const [response] = await Promise.all([
			page.waitForResponse(
				r => r.request().method() === method && /\/todos(?:\/\d+)?$/.test(new URL(r.url()).pathname)
			),
			click(),
		])
		expect(response.ok()).toBe(true)
	}
	return {
		title,
		toggle,
		async add() {
			await page.getByPlaceholder("New todo title").fill(title)
			await mutate("POST", () => page.getByRole("button", { name: /^add$/i }).click())
			await expect(toggle).toBeEnabled()
		},
		async complete() {
			await mutate("PUT", () => toggle.click())
			await expect(toggle).toBeChecked()
		},
		async remove() {
			await mutate("DELETE", () => remove.click())
			await expect(toggle).toHaveCount(0)
		},
		async reload() {
			await persisted(page, title)
			await page.reload()
			await expect(toggle).toBeVisible()
		},
	}
}

export async function withTodo(
	page: Page,
	action: (todo: ReturnType<typeof freshTodo>) => Promise<void>
) {
	const todo = freshTodo(page)
	try {
		await action(todo)
	} finally {
		if (!page.isClosed() && (await todo.toggle.isVisible())) await todo.remove()
	}
}

export const todoJourneys: Record<string, ProofJourney> = {
	"create-todo": async ({ page, step }) =>
		withTodo(page, async todo => {
			await step(async () => {
				await todos(page)
				await todo.add()
			})
			await step(todo.reload)
		}),
	"complete-todo": async ({ page, step }) =>
		withTodo(page, async todo => {
			await step(async () => {
				await todos(page)
				await todo.add()
				await todo.complete()
			})
		}),
	"delete-todo": async ({ page, step }) =>
		withTodo(page, async todo => {
			await step(async () => {
				await todos(page)
				await todo.add()
				await todo.complete()
				await todo.remove()
			})
		}),
	"reload-todos": async ({ page, step }) => {
		let before = 0
		await step(async () => {
			await todos(page)
			before = await count(page)
		})
		await step(async () => {
			await page.reload()
			expect(await count(page)).toBe(before)
		})
	},
	"first-visit-todo": async ({ page, step }) =>
		withTodo(page, async todo => {
			await step(async () => {
				expect(page.context().serviceWorkers()).toHaveLength(0)
				await page.goto("/todos")
				await page.evaluate(() => {
					document.documentElement.dataset.proofDocument = "original"
				})
				await todo.add()
			})
			await step(async () => {
				await expect
					.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller)), {
						timeout: 10000,
						message: "Requires the production service worker",
					})
					.toBe(true)
				expect(await page.evaluate(() => document.documentElement.dataset.proofDocument)).toBe(
					"original"
				)
				await expect(todo.toggle).toBeVisible()
			})
			await step(todo.reload)
		}),
}
