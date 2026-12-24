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
import {
	compare,
	renderTable,
	renderUncompared,
	type Measurements,
	type Thresholds,
} from "./compare.ts"
import { measureLatency } from "./latency.ts"
import { signIn } from "./sign-in.ts"
import { measureVitals } from "./vitals.ts"

type Baseline = { thresholds: Thresholds; vitals: Measurements; latency: Measurements }
type Results = {
	thresholds?: Thresholds
	bundle?: RouteSizes
	vitals?: Measurements
	latency?: Measurements
	/** "subject metric" for each number that failed against the baseline. */
	regressions?: string[]
}

const root = join(import.meta.dirname, "../../..")
const budgetsFile = join(import.meta.dirname, "budgets.json")
// A deployed environment has its own stored numbers.
const baselineFile = join(
	import.meta.dirname,
	process.env.PERF_BASELINE === "staging" ? "baseline.staging.json" : "baseline.json"
)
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

function judge(title: string, current: Measurements, baseline: Measurements, limits: Thresholds) {
	const rows = compare(current, baseline, limits)
	publish(renderTable(title, rows))
	save({
		regressions: rows
			.filter(row => row.status === "fail" || row.status === "missing")
			.map(row => `${row.name} ${row.metric}`),
	})
	for (const row of rows) {
		const text = `${title}, ${row.name} ${row.metric}: ${row.baseline} -> ${row.current}`
		if (row.status === "warn") e2eWarn(`::warning::${text}`)
		if (row.status === "fail" || row.status === "missing") e2eWarn(`::error::${text}`)
	}
	return !rows.some(row => row.status === "fail" || row.status === "missing")
}

function adminEmail() {
	return process.env.E2E_ADMIN_EMAIL ?? "admin@turbo-template.local"
}

function accountFor(entry: FeatureMapEntry) {
	if (entry.access === "anonymous") return null
	const admin = entry.access !== "authenticated"
	const email = admin ? adminEmail() : process.env.E2E_TEST_EMAIL
	const password = admin ? process.env.E2E_ADMIN_PASSWORD : process.env.E2E_TEST_PASSWORD
	if (!email || !password) throw new Error(`Set the e2e account variables to measure ${entry.id}`)
	return { email, password }
}

async function vitals(): Promise<boolean> {
	const { thresholds, vitals: baseline } = readJson<Baseline>(baselineFile)
	const current = await measureVitals(
		featureMap.filter(entry => entry.critical),
		{ webUrl, apiUrl, accountFor }
	)
	save({ thresholds, vitals: current })
	if (Object.keys(baseline).length === 0) {
		publish(renderUncompared("Web vitals", current))
		return true
	}
	return judge("Web vitals", current, baseline, thresholds)
}

async function latency(): Promise<boolean> {
	const { thresholds, latency: baseline } = readJson<Baseline>(baselineFile)
	const email = adminEmail()
	const password = process.env.E2E_ADMIN_PASSWORD
	if (!password) throw new Error("Set E2E_ADMIN_PASSWORD to measure latency")
	const cookies = await signIn(apiUrl, webUrl, { email, password })
	const cookie = cookies.map(({ name, value }) => `${name}=${value}`).join("; ")
	const current = await measureLatency(Object.keys(baseline), apiUrl, cookie)
	save({ thresholds, latency: current })
	return judge("API latency (ms)", current, baseline, thresholds)
}

function adopt(file: string): boolean {
	const results = readJson<Results>(file)
	const stored = readJson<Baseline>(baselineFile)
	if (results.bundle) writeJson(budgetsFile, budgetsFrom(results.bundle))
	writeJson(baselineFile, {
		...stored,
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
