import { expect, test, type Page } from "@playwright/test"

/** Put a point of a scene at the top of the window, `screens` window heights past its start. */
async function scrollInto(page: Page, id: string, screens = 0) {
	await page.evaluate(
		([target, past]) => {
			const top = document.getElementById(target)!.getBoundingClientRect().top + window.scrollY
			window.scrollTo({ top: top + past * window.innerHeight, behavior: "instant" })
		},
		[id, screens] as const
	)
}

const transformOf = (page: Page, selector: string) =>
	page.locator(selector).evaluate(element => getComputedStyle(element).transform)

const heldTop = (page: Page, selector: string) =>
	page.locator(selector).evaluate(element => Math.round(element.getBoundingClientRect().top))

/** The scenes load after the page. They are running once they have moved the big baton. */
async function waitForScenes(page: Page) {
	await expect.poll(() => transformOf(page, "[data-big-baton]")).not.toBe("none")
}

test.describe("home page story", () => {
	test("scrolling plays a held scene, and scrolling back reverses it", async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 })
		await page.goto("/")
		await waitForScenes(page)

		await scrollInto(page, "contract", 0.2)
		await expect.poll(() => heldTop(page, ".relay-contract-hold")).toBe(0)
		await page.waitForTimeout(900)
		const early = await transformOf(page, "[data-big-baton]")

		await scrollInto(page, "contract", 1.6)
		await expect.poll(() => transformOf(page, "[data-big-baton]")).not.toBe(early)
		expect(await heldTop(page, ".relay-contract-hold")).toBe(0)

		await scrollInto(page, "contract", 0.2)
		await expect.poll(() => transformOf(page, "[data-big-baton]")).toBe(early)
	})

	test("a section link lands on its heading", async ({ page }) => {
		await page.goto("/")
		await page
			.getByRole("navigation", { name: "Page sections" })
			.getByRole("link", { name: "Agents" })
			.click()
		await expect(page.getByRole("heading", { name: /coach every ai agent/i })).toBeInViewport()
	})

	test("renaming the contract field shows who breaks", async ({ page }) => {
		await page.goto("/")
		const rename = page.getByRole("switch", { name: /rename completed to done/i })
		await rename.click()
		await expect(rename).toBeChecked()
		await expect(page.getByText(/TS2339/)).toBeVisible()
		await expect(page.getByText(/TS2353/)).toHaveCount(1)
		await expect(page.getByText("API: todos.service.ts fails")).toBeVisible()
		await rename.click()
		await expect(page.getByText(/TS2339/)).toHaveCount(0)
	})

	test("choosing a workspace lists what it depends on", async ({ page }) => {
		await page.goto("/")
		await page.getByRole("button", { name: "db", exact: true }).click()
		await expect(page.getByText("packages/db", { exact: true })).toBeVisible()
		await expect(page.getByText(/^Depends on contracts, /)).toBeVisible()
	})

	test("reduced motion shows the finished page and holds nothing", async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 })
		await page.goto("/")
		await waitForScenes(page)
		await page.emulateMedia({ reducedMotion: "reduce" })
		await expect.poll(() => transformOf(page, "[data-big-baton]")).toBe("none")
		await expect(page.locator(".relay-contract-hold")).not.toHaveCSS("position", "sticky")
	})

	test("reloading and coming back keep the reader's place", async ({ page }) => {
		const errors: string[] = []
		page.on("pageerror", error => errors.push(error.message))
		await page.setViewportSize({ width: 1440, height: 900 })
		await page.goto("/")
		await waitForScenes(page)
		await scrollInto(page, "checks")
		const before = await page.evaluate(() => window.scrollY)
		// Heights are fractions of a pixel, so the browser may round them differently.
		const moved = () => page.evaluate(from => Math.abs(window.scrollY - from), before)

		await page.reload()
		await waitForScenes(page)
		await expect.poll(moved).toBeLessThan(3)

		await page.getByRole("link", { name: /^login$/i }).click()
		await expect(page).toHaveURL(/\/login/)
		await page.goBack()
		await waitForScenes(page)
		await expect.poll(moved).toBeLessThan(3)
		await expect(page.getByRole("heading", { name: /six hurdles/i })).toBeInViewport()
		expect(errors).toEqual([])
	})

	test("the header controls fit on every phone", async ({ page }) => {
		for (const width of [320, 360, 390, 412, 430, 480]) {
			await page.setViewportSize({ width, height: 800 })
			await page.goto("/")
			for (const control of [
				page.getByRole("link", { name: /^login$/i }),
				page.getByText("Menu", { exact: true }),
			]) {
				const box = (await control.boundingBox())!
				expect(box.x + box.width, `right edge at ${width}px`).toBeLessThanOrEqual(width)
			}
		}
	})

	test("the section menu opens and closes on a phone", async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 })
		await page.goto("/")
		const menu = page.getByText("Menu", { exact: true })
		const link = page
			.getByRole("navigation", { name: "Page sections" })
			.getByRole("link", { name: "Start" })
		await menu.click()
		await expect(link).toBeVisible()
		await page.mouse.click(200, 800)
		await expect(link).toBeHidden()
		await menu.click()
		await link.click()
		await expect(page.getByRole("heading", { name: "On your marks" })).toBeInViewport()
		await expect(link).toBeHidden()
	})

	test("nothing overflows sideways, from phone to desktop", async ({ page }) => {
		// Names on their way in stick out on purpose. Measure where they end up.
		await page.emulateMedia({ reducedMotion: "reduce" })
		for (const width of [320, 390, 768, 1024, 1440]) {
			await page.setViewportSize({ width, height: 800 })
			await page.goto("/")
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
			// The page clips what sticks out, so ask the parts that have to fit.
			for (const part of [".relay-header", ".relay-stack-row", ".relay-leg figure"]) {
				const excess = await page
					.locator(part)
					.evaluateAll(items => Math.max(...items.map(item => item.scrollWidth - item.clientWidth)))
				expect(excess, `${part} at ${width}px`).toBeLessThanOrEqual(0)
			}
		}
	})
})

test.describe("home page without its animation file", () => {
	// The service worker would fetch the file again and hand it to the page.
	test.use({ serviceWorkers: "block" })

	test("the page survives losing its animation file", async ({ page }) => {
		// Only GSAP's own chunk names ScrollTrigger.
		let isBlocked = false
		await page.route("**/_next/static/chunks/*.js", async route => {
			const response = await route.fetch()
			if ((await response.text()).includes("ScrollTrigger")) {
				isBlocked = true
				await route.abort()
			} else {
				await route.fulfill({ response })
			}
		})
		await page.goto("/")
		await expect.poll(() => isBlocked).toBe(true)
		await page.waitForTimeout(500)
		// No scene may be running, or the file came from somewhere else after all.
		await expect(page.locator("[data-running]")).toHaveCount(0)
		expect(await transformOf(page, "[data-big-baton]")).toBe("none")
		await expect(page.getByRole("heading", { level: 1 })).toContainText("TURBO")
		await expect(page.getByRole("switch", { name: /rename completed to done/i })).toBeEnabled()
	})
})

test.describe("home page without JavaScript", () => {
	test.use({ javaScriptEnabled: false })

	test("still shows every section", async ({ page }) => {
		await page.goto("/")
		for (const name of [
			"Three apps leave the line together",
			"Eleven workspaces, one stadium",
			"The contract is the baton",
			"Six hurdles before a change gets in",
			"On your marks",
			"Take the baton",
		]) {
			await expect(page.getByRole("heading", { name })).toBeVisible()
		}
	})
})
