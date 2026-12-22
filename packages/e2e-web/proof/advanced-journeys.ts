import { expect, type Response } from "@playwright/test"

import { cacheJourneys, dashboard, directory } from "./advanced-cache.ts"
import { todoJourneys } from "./advanced-todos.ts"
import { workerJourneys } from "./advanced-worker.ts"
import type { ProofJourney } from "./journey.ts"

function checkPolicy(response: Response | null) {
	const headers = response?.headers()
	expect(headers?.["content-security-policy"]).toContain("frame-ancestors 'none'")
	expect(headers?.["x-frame-options"]).toBe("DENY")
	expect(headers?.["x-content-type-options"]).toBe("nosniff")
	expect(headers?.["referrer-policy"]).toBe("strict-origin-when-cross-origin")
}

export const advancedJourneys: Record<string, ProofJourney> = {
	...cacheJourneys,
	...todoJourneys,
	...workerJourneys,
	"submit-ticket": async ({ page, step }) => {
		let status = 0
		await step(async () => {
			await page.goto("/submit-ticket")
			await page.getByLabel("Name").fill("Playwright Reporter")
			await page.getByLabel("Email").fill("pw@test.local")
			await page.getByLabel("Subject").fill(`Browser proof ${Date.now()}`)
			await page.getByLabel("Concern").fill("Submitted from the wired form.")
			const [response] = await Promise.all([
				page.waitForResponse(r => r.url().includes("/tickets") && r.request().method() === "POST"),
				page.getByRole("button", { name: "Submit Ticket" }).click(),
			])
			status = response.status()
		})
		await step(async () => {
			expect(status).toBe(200)
			await expect(page.getByRole("status")).toContainText("submitted")
			await expect(page.getByLabel("Subject")).toHaveValue("")
		})
	},
	"ticket-form-accessibility": async ({ page, step }) => {
		await step(async () => {
			await page.goto("/submit-ticket")
			for (const label of ["Name", "Email", "Subject", "Concern"])
				await expect(page.getByLabel(label)).toBeVisible()
			await page.getByLabel("Name").focus()
			await expect(page.getByLabel("Name")).toBeFocused()
		})
		await step(async () => {
			await page.setViewportSize({ width: 375, height: 812 })
			await page.reload()
			await expect(page.getByLabel("Concern")).toBeVisible()
			expect(
				await page.evaluate(
					() => document.documentElement.scrollWidth <= document.documentElement.clientWidth
				)
			).toBe(true)
		})
	},
	"user-management": async ({ page, step, useRole }) => {
		let response: Response | null = null
		await step(async () => {
			response = await directory(page)
		})
		await step(async () => {
			checkPolicy(response)
			const framer = await page.context().newPage()
			try {
				const blocked = framer.waitForEvent("console", message =>
					/frame-ancestors|X-Frame-Options/i.test(message.text())
				)
				await framer.setContent("<iframe></iframe>")
				await Promise.all([
					blocked,
					framer
						.locator("iframe")
						.evaluate((frame, url) => frame.setAttribute("src", url), page.url()),
				])
			} finally {
				await framer.close()
			}
		})
		await step(async () => {
			await useRole("userA")
			checkPolicy(await dashboard(page))
		})
	},
}
