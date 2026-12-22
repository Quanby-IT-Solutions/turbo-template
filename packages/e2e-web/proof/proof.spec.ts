import { writeFile } from "node:fs/promises"
import path from "node:path"
import { request, test, type Page } from "@playwright/test"

import { ADMIN_AUTH_FILE, AUTH_FILE, USER_B_AUTH_FILE } from "../constants.ts"
import { featureMap } from "../feature-map.ts"
import { ACCOUNTS, signInAs, type TestRole } from "../fixtures.ts"
import { advancedJourneys } from "./advanced-journeys.ts"
import { coreJourneys } from "./core-journeys.ts"
import { createRecorder, initialRole, needsFreshSession, type ProofJourney } from "./journey.ts"

const journeys: Record<string, ProofJourney> = { ...coreJourneys, ...advancedJourneys }
const stateFiles = { userA: AUTH_FILE, userB: USER_B_AUTH_FILE, admin: ADMIN_AUTH_FILE }

async function reuseSession(page: Page, role: TestRole) {
	const api = await request.newContext({ storageState: stateFiles[role] })
	try {
		const state = await api.storageState()
		if (!state.cookies.some(cookie => cookie.name === "better-auth.session_token")) return false
		const auth = process.env.E2E_AUTH_API_URL
		if (!auth) return false
		const response = await api.get(`${auth.replace(/\/$/, "")}/get-session`)
		if (!response.ok()) return false
		const session = (await response.json()) as { user?: { email?: string } } | null
		if (session?.user?.email !== ACCOUNTS[role].email) return false
		await page.context().addCookies((await api.storageState()).cookies)
		return true
	} finally {
		await api.dispose()
	}
}

const id = process.env.APP_PROVE_FEATURE
test(`prove ${id}`, async ({ browser, baseURL, viewport }, info) => {
	const output = process.env.APP_PROVE_OUTPUT
	const feature = featureMap.find(entry => entry.id === id)
	if (!feature || !output || !baseURL) throw new Error("Invalid proof configuration")
	const journey = journeys[feature.id]
	if (!journey) throw new Error(`No journey for ${feature.id}`)

	const context = await browser.newContext({
		baseURL,
		viewport,
		recordVideo:
			process.env.APP_PROVE_VIDEO === "1" ? { dir: info.outputPath("video") } : undefined,
	})
	const page = await context.newPage()
	const video = page.video()
	const recorder = createRecorder(feature, async file => {
		await page.screenshot({ path: path.join(output, file), timeout: 10_000 })
	})
	const { summary } = recorder
	page.on("console", message => {
		if (message.type() === "error") summary.consoleErrors.push(message.text())
	})
	page.on("pageerror", error => summary.consoleErrors.push(error.message))

	const useRole = async (role: TestRole) => {
		await context.clearCookies()
		if (!needsFreshSession(feature.id) && (await reuseSession(page, role))) return
		await signInAs(page, role)
	}

	try {
		try {
			const role = initialRole(feature)
			if (role) await useRole(role)
			await context.tracing.start({ screenshots: true, snapshots: true })
			try {
				await journey({ page, step: recorder.step, useRole, baseURL, info })
			} finally {
				await context.tracing.stop({ path: path.join(output, "trace.zip") })
			}
		} finally {
			await context.close()
			if (video) {
				await video.saveAs(path.join(output, "journey.webm"))
				await video.delete()
			}
		}
		recorder.finish()
	} finally {
		await writeFile(path.join(output, "summary.json"), JSON.stringify(summary, null, 2), {
			mode: 0o600,
		})
	}
})
