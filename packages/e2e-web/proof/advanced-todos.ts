import { randomUUID } from "node:crypto"
import { expect, type Page } from "@playwright/test"

import { ACCOUNTS, signOutToLogin } from "../fixtures.ts"
import { gotoAndSettle } from "../service-worker.ts"
import type { ProofJourney } from "./journey.ts"

async function snapshot(page: Page) {
	return page.evaluate(async () => {
		const keys: string[] = []
		const chunks: string[] = []
		function read<T>(request: IDBRequest<T>) {
			return new Promise<T>((resolve, reject) => {
				request.onsuccess = () => resolve(request.result)
				request.onerror = () => reject(request.error)
			})
		}
		for (const { name } of await indexedDB.databases()) {
			if (!name) continue
			const db = await read<IDBDatabase>(indexedDB.open(name))
			try {
				for (const storeName of db.objectStoreNames) {
					const store = db.transaction(storeName).objectStore(storeName)
					const [ids, values] = await Promise.all([read(store.getAllKeys()), read(store.getAll())])
					keys.push(...ids.filter((id): id is string => typeof id === "string"))
					chunks.push(
						...values.map((value: unknown) =>
							typeof value === "string" ? value : JSON.stringify(value)
						)
					)
				}
			} finally {
				db.close()
			}
		}
		return { keys, contents: chunks.join("\n") }
	})
}

async function persisted(page: Page, title = '"todos"') {
	await expect
		.poll(
			async () => {
				const { contents } = await snapshot(page)
				return contents.includes(title) && !contents.includes("optimistic-")
			},
			{ timeout: 20000 }
		)
		.toBe(true)
	const { keys } = await snapshot(page)
	expect(keys).not.toContain("REACT_QUERY_OFFLINE_CACHE")
	const scoped = keys.filter(key => key.startsWith("turbo-template-query-cache"))
	expect(scoped.length).toBeGreaterThan(0)
	for (const key of scoped) expect(key).toMatch(/^turbo-template-query-cache:.+/)
	return scoped
}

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

const rows = (page: Page) => page.getByRole("checkbox", { name: /^Toggle / })
async function count(page: Page) {
	await expect(rows(page).first().or(page.getByText("No todos yet"))).toBeVisible()
	return rows(page).count()
}

async function todos(page: Page) {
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

async function withTodo(page: Page, action: (todo: ReturnType<typeof freshTodo>) => Promise<void>) {
	const todo = freshTodo(page)
	try {
		await action(todo)
	} finally {
		if (!page.isClosed() && (await todo.toggle.isVisible())) await todo.remove()
	}
}

async function logout(page: Page) {
	await gotoAndSettle(page, "/")
	await signOutToLogin(page)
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
