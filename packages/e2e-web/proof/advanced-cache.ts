import { expect, type Page } from "@playwright/test"

import { ACCOUNTS, signOutToLogin } from "../fixtures.ts"
import { gotoAndSettle } from "../service-worker.ts"
import { persisted, snapshot } from "./advanced-storage.ts"
import { count, todos, withTodo } from "./advanced-todos.ts"
import type { ProofJourney } from "./journey.ts"

export async function dashboard(page: Page) {
	const response = await page.goto("/dashboard")
	await expect(
		page.locator('[data-slot="breadcrumb-page"]', { hasText: /dashboard/i })
	).toBeVisible()
	await expect(page).toHaveURL(/\/dashboard$/)
	return response
}

export async function directory(page: Page) {
	const response = await page.goto("/user-management")
	await expect(page.getByRole("heading", { name: /user management/i })).toBeVisible()
	await expect(page.getByText(ACCOUNTS.admin.email).first()).toBeVisible()
	return response
}

async function logout(page: Page) {
	await gotoAndSettle(page, "/")
	await signOutToLogin(page)
}

export const cacheJourneys: Record<string, ProofJourney> = {
	"cache-privacy": async ({ page, step }) => {
		await step(async () => {
			await dashboard(page)
			await directory(page)
		})
		await step(async () => {
			await todos(page)
			await persisted(page)
		})
		await step(async () => {
			const { contents } = await snapshot(page)
			for (const email of Object.values(ACCOUNTS).map(account => account.email))
				expect(contents.includes(email)).toBe(false)
			expect(contents).not.toMatch(/"rbac"|"session"|@turbo-template\.local/)
			expect(contents).toContain('"todos"')
		})
	},
	"personal-cache": async ({ page, step, useRole }) => {
		let first: string[] = []
		await step(async () => {
			await dashboard(page)
			await todos(page)
			first = await persisted(page)
		})
		await step(async () => {
			await logout(page)
			await useRole("admin")
			await dashboard(page)
			await directory(page)
			await todos(page)
		})
		await step(async () => {
			for (const key of await persisted(page)) expect(first).not.toContain(key)
		})
	},
	"restore-todos": async ({ page, step }) =>
		withTodo(page, async todo => {
			let before = 0
			const api = "**/example/todos**"
			await step(async () => {
				await dashboard(page)
				await directory(page)
				await todos(page)
				await todo.add()
				await persisted(page, todo.title)
			})
			try {
				await step(async () => {
					before = await count(page)
					expect(before).toBeGreaterThan(0)
					await page.route(api, route => route.abort("internetdisconnected"))
					await page.reload()
				})
				await step(async () => {
					await expect(todo.toggle).toBeVisible()
					expect(await count(page)).toBeGreaterThanOrEqual(before)
				})
			} finally {
				await page.unroute(api)
			}
		}),
	"clear-cache-on-logout": async ({ page, step }) => {
		let first: string[] = []
		await step(async () => {
			await dashboard(page)
			await todos(page)
			first = await persisted(page)
		})
		await step(async () => {
			await logout(page)
			await expect
				.poll(
					async () => {
						const { keys, contents } = await snapshot(page)
						return (
							first.some(key => keys.includes(key)) ||
							contents.includes(ACCOUNTS.userA.email) ||
							contents.includes('"todos"')
						)
					},
					{ timeout: 20000 }
				)
				.toBe(false)
		})
	},
}
