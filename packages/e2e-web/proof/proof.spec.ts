import { writeFile } from "node:fs/promises"
import path from "node:path"
import { request, test } from "@playwright/test"

import { ADMIN_AUTH_FILE, AUTH_FILE, USER_B_AUTH_FILE } from "../constants.ts"
import { featureMap } from "../feature-map.ts"
import { ACCOUNTS, signInAs, type TestRole } from "../fixtures.ts"
import { advancedJourneys } from "./advanced-journeys.ts"
import { coreJourneys } from "./core-journeys.ts"
import {
	captureSettled,
	createRecorder,
	establishSession,
	initialRole,
	keepEarlierAttempt,
	type ProofJourney,
} from "./journey.ts"

const journeys: Record<string, ProofJourney> = { ...coreJourneys, ...advancedJourneys }
const stateFiles = { userA: AUTH_FILE, userB: USER_B_AUTH_FILE, admin: ADMIN_AUTH_FILE }

async function readStoredSession(role: TestRole) {
	const api = await request.newContext({ storageState: stateFiles[role] })
	try {
		const state = await api.storageState()
		if (!state.cookies.some(cookie => cookie.name === "better-auth.session_token")) return null
		const auth = process.env.E2E_AUTH_API_URL
		if (!auth) return null
		const response = await api.get(`${auth.replace(/\/$/, "")}/get-session`)
		if (!response.ok()) return null
		const session = (await response.json()) as { user?: { email?: string } } | null
		return { session, cookies: (await api.storageState()).cookies }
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

	await keepEarlierAttempt(output, info.retry)

	const context = await browser.newContext({
		baseURL,
		viewport,
		recordVideo:
			process.env.APP_PROVE_VIDEO === "1" ? { dir: info.outputPath("video") } : undefined,
	})
	const page = await context.newPage()
	const video = page.video()
	const mask = [page.locator('input[type="password"]')]
	if (feature.id === "session-details") {
		mask.push(page.locator("pre"))
		// Screenshot masks don't cover video. Hide the payload before the first
		// paint while leaving its text available to the session assertions.
		await page.addInitScript(() => {
			const style = new CSSStyleSheet()
			style.replaceSync("pre { visibility: hidden !important }")
			document.adoptedStyleSheets = [...document.adoptedStyleSheets, style]
		})
	}
	const recorder = createRecorder(feature, async file => {
		await captureSettled({
			waitForLoadState: state => page.waitForLoadState(state, { timeout: 10_000 }),
			screenshot: () => page.screenshot({ path: path.join(output, file), mask, timeout: 10_000 }),
		})
	})
	const { summary } = recorder
	summary.attempt = info.retry
	context.on("console", message => {
		if (message.type() === "error") summary.consoleErrors.push(message.text())
	})
	context.on("weberror", error => summary.consoleErrors.push(error.error().message))

	const useRole = async (role: TestRole) => {
		await context.clearCookies()
		await establishSession(feature.id, ACCOUNTS[role].email, {
			readStored: () => readStoredSession(role),
			install: cookies => context.addCookies(cookies),
			signIn: async () => {
				await signInAs(page, role)
			},
		})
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
