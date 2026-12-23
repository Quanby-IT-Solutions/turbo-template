/**
 * Performance checks against a production build.
 *
 *   node perf/run.ts bundle | vitals | latency
 *   node perf/run.ts adopt <results.json>   # make a run's numbers the stored ones
 *
 * The stored numbers (budgets.json, baseline.json) change only through a pull
 * request that says why.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { featureMap, type FeatureMapEntry } from "../feature-map.ts"
import { e2eLog, e2eWarn } from "../log.ts"
import { budgetsFrom, checkBudgets, readRouteSizes, type RouteSizes } from "./bundle.ts"
import { compare, renderTable, type Measurements, type Thresholds } from "./compare.ts"
import { measureLatency } from "./latency.ts"
import { calibrate, confirm, normalise, speedFactor } from "./noise.ts"
import { signIn } from "./sign-in.ts"
import { measureVitals } from "./vitals.ts"

type Baseline = {
	thresholds: Thresholds
	calibrationMs?: number
	vitals: Measurements
	latency: Measurements
}
type Results = {
	calibrationMs?: number
	thresholds?: Thresholds
	bundle?: RouteSizes
	vitals?: Measurements
	latency?: Measurements
}

const root = join(import.meta.dirname, "../../..")
const budgetsFile = join(import.meta.dirname, "budgets.json")
const baselineFile = join(import.meta.dirname, "baseline.json")
const resultsFile = join(root, ".artifacts/performance/results.json")

const webUrl = process.env.BASE_URL ?? "http://localhost:3001"
const apiUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3000/api"

const readJson = <T>(file: string) => JSON.parse(readFileSync(file, "utf8")) as T
const writeJson = (file: string, value: unknown) =>
	writeFileSync(file, `${JSON.stringify(value, null, "\t")}\n`)

function save(part: Results) {
	mkdirSync(dirname(resultsFile), { recursive: true })
	const earlier = existsSync(resultsFile) ? readJson<Results>(resultsFile) : {}
	writeJson(resultsFile, { ...earlier, ...part })
}

function publish(markdown: string) {
	e2eLog(markdown)
	const summary = process.env.GITHUB_STEP_SUMMARY
	if (summary) appendFileSync(summary, `${markdown}\n`)
}

function bundle(): boolean {
	const sizes = readRouteSizes(join(root, "apps/web"))
	// The first check of a run: numbers from an earlier build must not survive.
	rmSync(resultsFile, { force: true })
	save({ bundle: sizes })
	const { rows, failures } = checkBudgets(sizes, readJson<RouteSizes>(budgetsFile))
	publish(
		[
			"### Client JavaScript per route (gzipped bytes)",
			"",
			"| Route | Size | Budget |",
			"|---|---:|---:|",
			...rows.map(row => `| ${row.route} | ${row.size} | ${row.budget ?? "none"} |`),
			"",
		].join("\n")
	)
	for (const failure of failures) e2eWarn(`::error::Bundle budget, ${failure}`)
	return failures.length === 0
}

/**
 * Measures, scales to the baseline machine's speed, and compares. A failure is
 * measured a second time before it fails the run.
 */
async function judge(
	title: string,
	kind: "vitals" | "latency",
	measure: (stored: Baseline) => Promise<Measurements>
): Promise<boolean> {
	const stored = readJson<Baseline>(baselineFile)
	const attempt = async () => {
		const calibrationMs = calibrate()
		const current = await measure(stored)
		const factor = speedFactor(calibrationMs, stored.calibrationMs)
		save({ thresholds: stored.thresholds, calibrationMs, [kind]: current })
		e2eLog(`Runner speed: ${calibrationMs} ms calibration, factor ${factor.toFixed(2)}`)
		return compare(normalise(current, factor), stored[kind], stored.thresholds)
	}
	let rows = await attempt()
	if (rows.some(row => row.status === "fail")) {
		e2eLog(`${title}: measuring again to confirm a failure`)
		rows = confirm(rows, await attempt())
	}
	publish(renderTable(title, rows))
	for (const row of rows) {
		const text = `${title}, ${row.name} ${row.metric}: ${row.baseline} -> ${row.current}`
		if (row.status === "warn") e2eWarn(`::warning::${text}`)
		if (row.status === "fail" || row.status === "missing") e2eWarn(`::error::${text}`)
	}
	return !rows.some(row => row.status === "fail" || row.status === "missing")
}

function accountFor(entry: FeatureMapEntry) {
	if (entry.access === "anonymous") return null
	const admin = entry.access !== "authenticated"
	const email = admin ? "admin@turbo-template.local" : process.env.E2E_TEST_EMAIL
	const password = admin ? process.env.E2E_ADMIN_PASSWORD : process.env.E2E_TEST_PASSWORD
	if (!email || !password) throw new Error(`Set the e2e account variables to measure ${entry.id}`)
	return { email, password }
}

const vitals = () =>
	judge("Web vitals", "vitals", () =>
		measureVitals(
			featureMap.filter(entry => entry.critical),
			{ webUrl, apiUrl, accountFor }
		)
	)

async function latency(): Promise<boolean> {
	const email = "admin@turbo-template.local"
	const password = process.env.E2E_ADMIN_PASSWORD
	if (!password) throw new Error("Set E2E_ADMIN_PASSWORD to measure latency")
	const cookies = await signIn(apiUrl, webUrl, { email, password })
	const cookie = cookies.map(({ name, value }) => `${name}=${value}`).join("; ")
	return judge("API latency (ms)", "latency", stored =>
		measureLatency(Object.keys(stored.latency), apiUrl, cookie)
	)
}

function adopt(file: string): boolean {
	const results = readJson<Results>(file)
	const stored = readJson<Baseline>(baselineFile)
	if (results.bundle) writeJson(budgetsFile, budgetsFrom(results.bundle))
	writeJson(baselineFile, {
		...stored,
		calibrationMs: results.calibrationMs ?? stored.calibrationMs,
		vitals: results.vitals ?? stored.vitals,
		latency: results.latency ?? stored.latency,
	})
	return true
}

const [command, argument] = process.argv.slice(2)
const commands: Record<string, () => boolean | Promise<boolean>> = {
	bundle,
	vitals,
	latency,
	adopt: () => {
		if (!argument) throw new Error("Usage: node perf/run.ts adopt <results.json>")
		return adopt(argument)
	},
}
const run = command ? commands[command] : undefined
if (!run) throw new Error(`Usage: node perf/run.ts ${Object.keys(commands).join(" | ")}`)
if (!(await run())) process.exitCode = 1
