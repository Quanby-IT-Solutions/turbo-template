import { expect, type Page } from "@playwright/test"

import { ACCOUNTS, signInRetryDelayMs, signOutToLogin } from "../fixtures.ts"
import { readScalarBundle } from "../scalar-bundle.ts"
import { gotoAndSettle } from "../service-worker.ts"
import type { ProofJourney } from "./journey.ts"

const loginButton = (page: Page) => page.getByRole("button", { name: /^login$/i })
const password = (page: Page) => page.getByLabel("Password", { exact: true })

async function followSignUp(page: Page) {
	await page.getByRole("link", { name: /sign up/i }).click()
	await expect(page).toHaveURL("/register")
	await expect(page.getByRole("heading", { name: /create an account/i })).toBeVisible()
}

async function followSignIn(page: Page) {
	await page.getByRole("link", { name: /sign in/i }).click()
	await expect(page).toHaveURL("/login")
	await expect(loginButton(page)).toBeVisible()
}

async function checkDashboard(page: Page) {
	await expect(page).toHaveURL("/dashboard")
	await expect(
		page.locator('[data-slot="breadcrumb-page"]', { hasText: /dashboard/i })
	).toBeVisible()
}

async function checkRedirect(page: Page, path: string) {
	await page.goto(path)
	await expect(page, "Run the web app with a reachable session service").toHaveURL(
		/\/login(?:\?|$)/
	)
	await expect(loginButton(page)).toBeVisible()
}

function guardJourney(path: "/dashboard" | "/examples/todos"): ProofJourney {
	return async ({ page, step }) => {
		await step(async () => {
			await checkRedirect(page, path)
		})
		await step(async () => {
			const origin = process.env.APP_PROVE_UNAVAILABLE_URL
			if (!origin)
				throw new Error(
					"Set APP_PROVE_UNAVAILABLE_URL to a second web app with an unreachable session service."
				)
			const url = new URL(path, origin)
			await page.goto(url.href)
			await expect(page, "The second web app must have an unreachable session service").toHaveURL(
				url.href
			)
			if (path === "/dashboard") {
				await expect(page.getByTestId("session-unavailable")).toBeVisible()
			} else {
				await expect(page.getByText("Todos API Example")).toBeVisible()
			}
		})
	}
}

export const coreJourneys: Record<string, ProofJourney> = {
	"public-home": async ({ page, step }) => {
		await step(async () => {
			await page.goto("/")
			await expect(page).toHaveURL("/")
		})
		await step(async () => {
			await expect(page.getByRole("heading", { level: 1 })).toContainText(/turbo template/i)
			await expect(page.getByText(/welcome everyone/i)).toBeVisible()
			await expect(page.getByText(/full-stack monorepo template/i)).toBeVisible()
			const login = page.getByRole("link", { name: /^login$/i })
			await expect(login).toBeVisible()
			await expect(login).toHaveAttribute("href", "/login")
		})
	},
	"home-story": async ({ page, step }) => {
		const baton = page.locator("[data-big-baton]")
		const transform = () => baton.evaluate(element => getComputedStyle(element).transform)
		const scrollPast = (screens: number) =>
			page.locator("#contract").evaluate((section, past) => {
				const top = section.getBoundingClientRect().top + window.scrollY
				window.scrollTo({ top: top + past * window.innerHeight, behavior: "instant" })
			}, screens)
		await step(async () => {
			await page.setViewportSize({ width: 1440, height: 900 })
			await page.goto("/")
			await expect.poll(transform).not.toBe("none")
			await scrollPast(0.2)
			const early = await transform()
			await scrollPast(1)
			await expect.poll(transform).not.toBe(early)
			await expect(
				page.getByRole("heading", { name: "The contract is the baton" })
			).toBeInViewport()
		})
		await step(async () => {
			await page.getByRole("switch", { name: /rename completed to done/i }).click()
			await expect(page.getByText(/TS2339/)).toBeVisible()
			await expect(page.getByText(/TS2353/)).toBeVisible()
		})
		await step(async () => {
			await page.getByRole("button", { name: "db", exact: true }).click()
			await expect(page.getByText(/^Depends on contracts, /)).toBeVisible()
		})
		await step(async () => {
			await page.emulateMedia({ reducedMotion: "reduce" })
			await expect.poll(transform).toBe("none")
			await expect(page.locator(".relay-contract-hold")).not.toHaveCSS("position", "sticky")
		})
	},
	"auth-navigation": async ({ page, step }) => {
		await step(async () => {
			await page.goto("/")
			await page.getByRole("link", { name: /^login$/i }).click()
			await expect(page).toHaveURL("/login")
			await followSignUp(page)
		})
		await step(async () => {
			await followSignIn(page)
		})
	},
	"login": async ({ page, step }) => {
		const email = page.getByLabel(/email/i)
		await step(async () => {
			await page.goto("/login")
			await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible()
			await expect(email).toBeVisible()
			await expect(password(page)).toBeVisible()
		})
		await step(async () => {
			await email.fill("not-an-email")
			await password(page).fill("")
			await loginButton(page).click()
			await expect(page).toHaveURL("/login")
			expect(await email.evaluate((el: HTMLInputElement) => el.validity.typeMismatch)).toBe(true)
			expect(
				await password(page).evaluate((el: HTMLInputElement) => el.validity.valueMissing)
			).toBe(true)
		})
	},
	"login-rejected": async ({ page, step }) => {
		let status = 0
		await step(async () => {
			await gotoAndSettle(page, "/login")
			for (let attempt = 1; attempt <= 3; attempt++) {
				await page.getByLabel(/email/i).fill(ACCOUNTS.userA.email)
				await password(page).fill("WrongPassword123")
				const [response] = await Promise.all([
					page.waitForResponse(
						res => res.url().includes("sign-in/email") && res.request().method() === "POST"
					),
					loginButton(page).click(),
				])
				status = response.status()
				if (status !== 429 || attempt === 3) break
				await page.waitForTimeout(signInRetryDelayMs(response.headers()["x-retry-after"]))
			}
		})
		await step(async () => {
			expect(status, "The auth service must reject the incorrect password").toBe(401)
			await expect(page).toHaveURL("/login")
			const banner = page.getByTestId("login-error")
			await expect(banner).toBeVisible()
			await expect(banner).toHaveAttribute("role", "alert")
			await expect(banner).toHaveText(/invalid|incorrect|failed to sign in/i)
		})
	},
	"registration-form": async ({ page, step }) => {
		await step(async () => {
			await page.goto("/login")
			await followSignUp(page)
			await expect(page.getByLabel(/name/i)).toBeVisible()
			await expect(page.getByLabel(/email/i)).toBeVisible()
			await expect(password(page)).toBeVisible()
			await expect(page.getByRole("button", { name: /create account/i })).toBeVisible()
		})
		await step(async () => {
			await followSignIn(page)
		})
	},
	"forgot-password": async ({ page, step }) => {
		await step(async () => {
			await page.goto("/login")
			await page.getByRole("link", { name: "Forgot your password?" }).click()
			await expect(page).toHaveURL("/forgot-password")
		})
		await step(async () => {
			await expect(page.getByLabel("Email")).toBeVisible()
			await expect(page.getByRole("button", { name: "Send reset link" })).toBeVisible()
			await page.getByRole("link", { name: "Back to login" }).click()
			await expect(page).toHaveURL("/login")
		})
	},
	"signed-in-home": async ({ page, step }) => {
		await step(async () => {
			await page.goto("/")
			await expect(page).toHaveURL("/")
		})
		await step(async () => {
			await expect(page.locator("p").filter({ hasText: /^Hello\s/ })).toContainText(
				ACCOUNTS.userA.name
			)
			await expect(page.getByRole("button", { name: /logout/i })).toBeVisible()
			await expect(page.getByRole("link", { name: /^login$/i })).not.toBeVisible()
		})
	},
	"revisit-login": async ({ page, step }) => {
		await step(async () => {
			await page.goto("/")
			await expect(page.getByRole("button", { name: /logout/i })).toBeVisible()
			await page.goto("/login")
			await expect(loginButton(page)).toBeVisible()
		})
		await step(async () => {
			await page.goto("/dashboard")
			await checkDashboard(page)
		})
	},
	"dashboard": async ({ page, step }) => {
		await step(async () => {
			await page.goto("/dashboard")
			await checkDashboard(page)
		})
	},
	"dashboard-guard": guardJourney("/dashboard"),
	"todos-example-guard": guardJourney("/examples/todos"),
	"session-details": async ({ page, step }) => {
		await step(async () => {
			await page.goto("/session")
			await expect(page.getByText("Server Session")).toBeVisible()
			await expect(page.getByText("Client Session")).toBeVisible()
		})
		await step(async () => {
			await expect(page.locator("pre").first()).toContainText(ACCOUNTS.userA.email)
		})
	},
	"account": async ({ page, step }) => {
		await step(async () => {
			await page.goto("/account")
			await expect(
				page.getByText("Profile and account settings will be available here soon.")
			).toBeVisible()
		})
		await step(async () => {
			await page.getByRole("link", { name: "Back to dashboard" }).click()
			await checkDashboard(page)
		})
	},
	"sign-out": async ({ page, step }) => {
		await step(async () => {
			await gotoAndSettle(page, "/")
			await signOutToLogin(page)
		})
		await step(async () => {
			await checkRedirect(page, "/dashboard")
		})
	},
	"privacy": async ({ page, step }) => {
		await step(async () => {
			await page.goto("/privacy")
			await expect(page.getByRole("heading", { name: "Privacy Policy" })).toBeVisible()
			await expect(page.getByRole("heading", { name: "Deleting your account" })).toBeVisible()
		})
	},
	"sentry-diagnostics": async ({ page, step }) => {
		await step(async () => {
			const response = await page.goto("/sentry-diagnostics")
			expect(response?.status(), "Use a production web build").toBe(404)
			await expect(page.getByRole("heading", { name: "Sentry diagnostics" })).not.toBeVisible()
		})
	},
	"api-reference": async ({ page, step }) => {
		const bundle = readScalarBundle()
		const statuses: number[] = []
		let policy = ""
		await step(async () => {
			const auth = process.env.E2E_AUTH_API_URL
			const docs = process.env.E2E_API_DOCS_URL ?? (auth && new URL("/api/v1/docs", auth).href)
			if (!docs) throw new Error("Set E2E_API_DOCS_URL to a backend with documentation enabled.")
			page.on("response", response => {
				if (response.url() === bundle.url) statuses.push(response.status())
			})
			const response = await page.goto(docs)
			expect(response?.status(), "Enable API documentation on the backend").toBe(200)
			policy = response?.headers()["content-security-policy"] ?? ""
		})
		await step(async () => {
			await expect(page.locator("#app")).toContainText("API Documentation v1", { timeout: 30_000 })
			await expect(page.locator("#app")).toContainText(/health check/i)
			const script = page.locator(`script[src="${bundle.url}"]`)
			await expect(script).toHaveAttribute("integrity", bundle.integrity)
			await expect(script).toHaveAttribute("crossorigin", "anonymous")
			expect(statuses).toContain(200)
			expect(policy).toContain("default-src 'none'")
			expect(policy).toContain(bundle.url)
			expect(policy).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/)
		})
	},
}
