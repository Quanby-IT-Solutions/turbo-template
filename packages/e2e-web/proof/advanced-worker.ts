import { expect, type Page } from "@playwright/test"

import type { ProofJourney } from "./journey.ts"

async function controlledHome(page: Page, url = "/") {
	await page.goto(url)
	await expect
		.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller)), {
			timeout: 10000,
			message: "Requires a production build with an active service worker",
		})
		.toBe(true)
}

async function outage(page: Page, baseURL: string, placeholder = true) {
	const origin = new URL(process.env.APP_PROVE_UNAVAILABLE_URL || baseURL).origin
	const probe = await page.request.get(`${origin}/dashboard`, { maxRedirects: 0 })
	expect(
		probe.status(),
		"Set APP_PROVE_UNAVAILABLE_URL to a production web app with the session service unavailable"
	).toBe(500)
	await controlledHome(page, origin)
	if (placeholder)
		await page
			.context()
			.addCookies([
				{ name: "better-auth.session_token", value: "placeholder-session", url: origin },
			])
}

async function failedDashboard(page: Page) {
	const response = await page.goto(new URL("/dashboard", page.url()).href)
	const alert = page.getByTestId("session-unavailable")
	await expect(alert).toHaveAttribute("role", "alert")
	await expect(alert.getByRole("button", { name: "Try again" })).toBeVisible()
	return response?.status()
}

async function cachedPages(page: Page, path: string) {
	return page.evaluate(async pathname => {
		const entries = []
		for (const name of await caches.keys()) {
			const cache = await caches.open(name)
			for (const request of await cache.keys()) {
				if (new URL(request.url).pathname !== pathname) continue
				const stored = await cache.match(request)
				if (!stored) continue
				const body = await stored.text()
				entries.push({
					name,
					status: stored.status,
					error: /(?:^E\{|(?:^|\n)[0-9a-fA-F]+:E\{)/.test(body),
					size: body.length,
				})
			}
		}
		return entries
	}, path)
}

async function noCachedErrors(page: Page) {
	const entries = await cachedPages(page, "/dashboard")
	expect(entries.filter(entry => entry.error || entry.status >= 500)).toEqual([])
}

/**
 * Presses "Try again" until the page refetches the dashboard. One press can be
 * lost, or land on the generic error screen without a request, and waiting for
 * a response with no limit then hangs the whole proof.
 */
async function retryUntilFetched(page: Page) {
	for (let attempt = 1; ; attempt++) {
		const fetched = page
			.waitForResponse(
				r =>
					new URL(r.url()).pathname === "/dashboard" &&
					r.request().headers()["rsc"] === "1" &&
					r.request().headers()["next-router-prefetch"] !== "1",
				{ timeout: 10_000 }
			)
			.catch(() => null)
		await page.getByRole("button", { name: "Try again" }).click()
		const response = await fetched
		if (response) return response
		if (attempt === 3) throw new Error('"Try again" did not refetch the dashboard')
	}
}

export const workerJourneys: Record<string, ProofJourney> = {
	"private-email-links": async ({ page, step }) => {
		await step(() => controlledHome(page))
		await step(async () => {
			await page.goto("/reset-password?token=proof-reset", { waitUntil: "networkidle" })
			await page.goto("/verify-email?token=proof-verify&callbackURL=/dashboard", {
				waitUntil: "networkidle",
			})
			await page.goto("/", { waitUntil: "networkidle" })
		})
		await step(async () => {
			const urls = await page.evaluate(async () => {
				const urls: string[] = []
				for (const name of await caches.keys()) {
					const cache = await caches.open(name)
					for (const request of await cache.keys()) urls.push(request.url)
				}
				return urls
			})
			expect(urls.length).toBeGreaterThan(0)
			expect(
				urls.some(url => /proof-reset|proof-verify|[?&](token|code|otp|secret)=/i.test(url))
			).toBe(false)
		})
	},
	"offline-dashboard": async ({ page, step }) => {
		await step(async () => {
			await controlledHome(page)
			expect((await page.goto("/~offline", { waitUntil: "networkidle" }))?.ok()).toBe(true)
		})
		try {
			await step(async () => {
				await page.context().setOffline(true)
				try {
					const response = await page.goto("/dashboard")
					if (response?.ok()) await expect(page.locator("body")).not.toContainText(/offline/i)
				} catch (error) {
					if (
						!(
							error instanceof Error &&
							/net::ERR_(INTERNET_DISCONNECTED|FAILED)/.test(error.message)
						)
					)
						throw error
				}
			})
		} finally {
			await page.context().setOffline(false)
		}
	},
	"dashboard-server-error": async ({ page, step, baseURL }) => {
		let status: number | undefined
		await step(() => outage(page, baseURL))
		await step(async () => {
			status = await failedDashboard(page)
		})
		await step(async () => {
			expect(status).toBe(500)
			await noCachedErrors(page)
		})
	},
	"retry-dashboard": async ({ page, step, baseURL }) => {
		await step(async () => {
			await outage(page, baseURL)
			expect(await failedDashboard(page)).toBe(500)
		})
		await step(async () => {
			const response = await retryUntilFetched(page)
			expect(response.status()).toBe(200)
			await response.finished()
			await expect(page.getByTestId("session-unavailable")).toBeVisible()
			await page.waitForLoadState("networkidle")
			await noCachedErrors(page)
		})
	},
	"offline-dashboard-return": async ({ page, step, baseURL }) => {
		const link = page.getByRole("link", { name: "Dashboard" })
		await step(async () => {
			await outage(page, baseURL)
			await link.click()
			await expect(page.getByTestId("session-unavailable")).toBeVisible()
		})
		try {
			await step(async () => {
				await controlledHome(page, new URL("/", page.url()).href)
				await page.context().setOffline(true)
				await link.click()
			})
			await step(async () => {
				// Allow a delayed client navigation to replace home before checking for replay.
				await page.waitForTimeout(2000)
				await expect(page.getByTestId("session-unavailable")).toHaveCount(0)
				await expect(page.getByRole("heading", { name: "TURBO TEMPLATE." })).toBeVisible()
				await expect(page).toHaveURL(/\/$/)
				await noCachedErrors(page)
			})
		} finally {
			await page.context().setOffline(false)
		}
	},
	"cache-session-page": async ({ page, step, baseURL }) => {
		await step(async () => {
			await outage(page, baseURL, false)
			await page.getByRole("link", { name: "Session" }).click()
		})
		await step(async () => {
			await expect(page.getByText("Server Session")).toBeVisible()
			await expect
				.poll(async () =>
					(await cachedPages(page, "/session")).some(
						entry =>
							entry.name === "pages-rsc" && entry.status === 200 && !entry.error && entry.size > 0
					)
				)
				.toBe(true)
		})
	},
}
