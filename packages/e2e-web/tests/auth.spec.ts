import { expect, test } from "@playwright/test"

test.describe("login page", () => {
	test.beforeEach(async ({ page }) => {
		await page.goto("/login")
	})

	test("displays the login heading", async ({ page }) => {
		await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible()
	})

	test("has an email input", async ({ page }) => {
		await expect(page.getByLabel(/email/i)).toBeVisible()
	})

	test("has a password input", async ({ page }) => {
		await expect(page.getByLabel("Password", { exact: true })).toBeVisible()
	})

	test("has a login submit button", async ({ page }) => {
		await expect(page.getByRole("button", { name: /^login$/i })).toBeVisible()
	})

	test("has a link to the register page", async ({ page }) => {
		const link = page.getByRole("link", { name: /sign up/i })
		await expect(link).toBeVisible()
		await expect(link).toHaveAttribute("href", "/register")
	})

	test("navigates to register when Sign up is clicked", async ({ page }) => {
		await page.getByRole("link", { name: /sign up/i }).click()
		await expect(page).toHaveURL(/\/register/)
	})

	test("opens password recovery and returns to login", async ({ page }) => {
		await page.getByRole("link", { name: "Forgot your password?" }).click()
		await expect(page).toHaveURL("/forgot-password")
		await expect(page.getByLabel("Email")).toBeVisible()
		await expect(page.getByRole("button", { name: "Send reset link" })).toBeVisible()

		await page.getByRole("link", { name: "Back to login" }).click()
		await expect(page).toHaveURL("/login")
	})

	test("blocks submit with invalid email / missing password (native validation)", async ({
		page,
	}) => {
		const email = page.getByLabel(/email/i)
		const password = page.getByLabel("Password", { exact: true })

		await email.fill("not-an-email")
		await password.fill("")

		await page.getByRole("button", { name: /^login$/i }).click()
		await expect(page).toHaveURL(/\/login/)

		// Login form uses native constraints (type=email + required). Assert validity states.
		await expect(email.evaluate((el: HTMLInputElement) => el.validity.typeMismatch)).resolves.toBe(
			true
		)
		await expect(
			password.evaluate((el: HTMLInputElement) => el.validity.valueMissing)
		).resolves.toBe(true)
	})
})

test.describe("register page", () => {
	test.beforeEach(async ({ page }) => {
		await page.goto("/register")
	})

	test("displays the register heading", async ({ page }) => {
		await expect(page.getByRole("heading", { name: /create an account/i })).toBeVisible()
	})

	test("has a name input", async ({ page }) => {
		await expect(page.getByLabel(/name/i)).toBeVisible()
	})

	test("has an email input", async ({ page }) => {
		await expect(page.getByLabel(/email/i)).toBeVisible()
	})

	test("has a password input", async ({ page }) => {
		await expect(page.getByLabel("Password", { exact: true })).toBeVisible()
	})

	test("has a create account submit button", async ({ page }) => {
		await expect(page.getByRole("button", { name: /create account/i })).toBeVisible()
	})

	test("has a link back to the login page", async ({ page }) => {
		const link = page.getByRole("link", { name: /sign in/i })
		await expect(link).toBeVisible()
		await expect(link).toHaveAttribute("href", "/login")
	})

	test("navigates to login when Sign in is clicked", async ({ page }) => {
		await page.getByRole("link", { name: /sign in/i }).click()
		await expect(page).toHaveURL(/\/login/)
	})
})
