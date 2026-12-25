import { chromium } from "@playwright/test"

import type { FeatureMapEntry } from "../feature-map.ts"
import { median, type Measurements } from "./compare.ts"
import { signIn, type Account } from "./sign-in.ts"

/** Odd, and enough that one slow load on a busy runner can't move the median much. */
const RUNS = 9
/** Slows the CPU so main-thread blocking shows up on a fast runner. */
const CPU_SLOWDOWN = 4
/** A fixed link, so a heavier or chattier page shows up in LCP. */
const NETWORK = {
	offline: false,
	latency: 40,
	downloadThroughput: (10 * 1024 * 1024) / 8,
	uploadThroughput: (5 * 1024 * 1024) / 8,
}
/** How long the page is left to shift and block after it goes quiet. */
const SETTLE_MS = 2000

export type VitalsTarget = {
	webUrl: string
	apiUrl: string
	accountFor: (entry: FeatureMapEntry) => Account | null
}

type Collected = { lcp: number; cls: number; tbt: number }

/** Runs in the page before its own scripts. */
function observeVitals() {
	const vitals = { lcp: 0, cls: 0, tbt: 0 }
	Object.assign(window, { __vitals: vitals })
	const watch = (type: string, handle: (entry: PerformanceEntry) => void) =>
		new PerformanceObserver(list => list.getEntries().forEach(handle)).observe({
			type,
			buffered: true,
		})
	watch("largest-contentful-paint", entry => {
		vitals.lcp = entry.startTime
	})
	// CLS is the worst burst of shifts: gaps under 1s, no longer than 5s.
	let burst = 0
	let burstStart = 0
	let previous = 0
	watch("layout-shift", entry => {
		const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean }
		if (shift.hadRecentInput) return
		if (shift.startTime - previous > 1000 || shift.startTime - burstStart > 5000) {
			burst = 0
			burstStart = shift.startTime
		}
		previous = shift.startTime
		burst += shift.value
		vitals.cls = Math.max(vitals.cls, burst)
	})
	watch("longtask", entry => {
		vitals.tbt += Math.max(0, entry.duration - 50)
	})
}

/** LCP and TBT in milliseconds and CLS, per entry, each the median of nine cold loads. */
export async function measureVitals(
	entries: readonly FeatureMapEntry[],
	target: VitalsTarget
): Promise<Measurements> {
	const browser = await chromium.launch()
	try {
		const results: Measurements = {}
		for (const entry of entries) {
			const route = entry.routes[0]!
			const runs: Collected[] = []
			// One sign-in for all runs: the endpoint is rate limited.
			const account = target.accountFor(entry)
			const cookies = account ? await signIn(target.apiUrl, target.webUrl, account) : []
			for (let run = 0; run < RUNS; run++) {
				const context = await browser.newContext()
				try {
					await context.addCookies(cookies.map(cookie => ({ ...cookie, url: target.apiUrl })))
					const page = await context.newPage()
					const session = await context.newCDPSession(page)
					await session.send("Network.emulateNetworkConditions", NETWORK)
					await session.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN })
					await page.addInitScript(observeVitals)
					const response = await page.goto(new URL(route, target.webUrl).href, {
						waitUntil: "networkidle",
					})
					// A redirect or an error page would be measured as if it were the journey.
					const landed = new URL(page.url()).pathname
					if (!response?.ok() || landed !== route) {
						throw new Error(`${entry.id}: ${route} gave ${response?.status()} at ${landed}`)
					}
					await page.waitForTimeout(SETTLE_MS)
					const vitals = await page.evaluate(
						() => (window as unknown as { __vitals: Collected }).__vitals
					)
					if (!vitals.lcp) throw new Error(`${entry.id}: no LCP was recorded`)
					runs.push(vitals)
				} finally {
					await context.close()
				}
			}
			results[entry.id] = {
				lcp: Math.round(median(runs.map(r => r.lcp))),
				cls: Math.round(median(runs.map(r => r.cls)) * 1000) / 1000,
				tbt: Math.round(median(runs.map(r => r.tbt))),
			}
		}
		return results
	} finally {
		await browser.close()
	}
}
