import type { Page, TestInfo } from "@playwright/test"

import type { FeatureMapEntry } from "../feature-map.ts"
import type { TestRole } from "../fixtures.ts"

export type ProofJourney = (context: {
	page: Page
	step: (action: () => Promise<void>) => Promise<void>
	useRole: (role: TestRole) => Promise<void>
	baseURL: string
	info: TestInfo
}) => Promise<void>

export function initialRole(feature: FeatureMapEntry): TestRole | null {
	if (feature.access === "anonymous") return null
	if (feature.id === "cache-privacy" || feature.id === "restore-todos") return "admin"
	return feature.access === "authenticated" ? "userA" : "admin"
}

export async function establishSession<Cookie>(
	id: string,
	email: string,
	auth: {
		readStored: () => Promise<{
			session: { user?: { email?: string } } | null
			cookies: Cookie[]
		} | null>
		install: (cookies: Cookie[]) => Promise<void>
		signIn: () => Promise<void>
	}
) {
	// Logout revokes the session server-side, even when its cookies were copied.
	if (!["sign-out", "personal-cache", "clear-cache-on-logout"].includes(id)) {
		const stored = await auth.readStored()
		if (stored?.session?.user?.email === email) return auth.install(stored.cookies)
	}
	await auth.signIn()
}

type Status = "passed" | "failed"
type Step = { number: number; title: string; status: Status; screenshot: string | null }
type Summary = {
	featureId: string
	status: Status
	failedStep: string | null
	consoleErrors: string[]
	steps: Step[]
}

export function createRecorder(feature: FeatureMapEntry, capture: (file: string) => Promise<void>) {
	const summary: Summary = {
		featureId: feature.id,
		status: "failed",
		failedStep: null,
		consoleErrors: [],
		steps: [],
	}

	async function step(action: () => Promise<void>) {
		const index = summary.steps.length
		const title = feature.steps[index]
		if (!title) throw new Error(`Unexpected step ${index + 1} for ${feature.id}`)
		const file = `${String(index + 1).padStart(2, "0")}.png`
		const record: Step = { number: index + 1, title, status: "failed", screenshot: null }
		summary.steps.push(record)
		summary.failedStep = title
		try {
			await action()
		} catch (error) {
			// A closed page can also break the screenshot. Keep the original failure.
			await capture(file).then(
				() => {
					record.screenshot = file
				},
				() => {}
			)
			throw error
		}
		await capture(file)
		record.screenshot = file
		record.status = "passed"
		summary.failedStep = null
	}

	function finish() {
		const missing = feature.steps[summary.steps.length]
		if (missing) {
			summary.failedStep = missing
			throw new Error(`Missing step for ${feature.id}: ${missing}`)
		}
		if (summary.steps.some(item => item.status === "failed")) throw new Error("Failed proof step")
		summary.status = "passed"
	}
	return { step, finish, summary }
}
