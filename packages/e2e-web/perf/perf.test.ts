import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, it } from "node:test"

import { budgetsFrom, checkBudgets, readRouteSizes } from "./bundle.ts"
import { compare, median, percentile, renderTable, renderUncompared } from "./compare.ts"
import { resolveProcedure } from "./latency.ts"

const thresholds = { warn: 0.1, fail: 0.25, floors: { lcp: 200, p50: 5 } }

const statusOf = (current: number, baseline: number | undefined, metric = "lcp") =>
	compare(
		{ login: { [metric]: current } },
		baseline === undefined ? {} : { login: { [metric]: baseline } },
		thresholds
	)[0]?.status

void describe("compare", () => {
	void it("warns past 10% and fails past 25%", () => {
		assert.equal(statusOf(2100, 2000), "ok")
		assert.equal(statusOf(2300, 2000), "warn")
		assert.equal(statusOf(2600, 2000), "fail")
	})

	void it("reports an improvement past 10%", () => {
		assert.equal(statusOf(1700, 2000), "improved")
	})

	void it("only warns, and does not fail, below the metric's floor", () => {
		assert.equal(statusOf(300, 150), "warn")
		assert.equal(statusOf(9, 5, "p50"), "warn")
		assert.equal(statusOf(20, 5, "p50"), "fail")
	})

	void it("does not count a fall below the floor as an improvement", () => {
		assert.equal(statusOf(50, 150), "ok")
	})

	void it("flags a measurement that has no baseline", () => {
		assert.equal(statusOf(100, undefined), "missing")
	})

	void it("flags a baseline that was not measured", () => {
		const rows = compare({}, { login: { lcp: 100 } }, thresholds)
		assert.deepEqual(
			rows.map(row => [row.name, row.metric, row.status]),
			[["login", "lcp", "missing"]]
		)
	})

	void it("lists every row with its change in the table", () => {
		const table = renderTable(
			"Latency",
			compare({ a: { p50: 20 } }, { a: { p50: 10 } }, thresholds)
		)
		assert.match(table, /### Latency/)
		assert.match(table, /\| a \| p50 \| 10 \| 20 \| \+100% \| fail \|/)
	})
})

void describe("the stored floors", () => {
	const stored = JSON.parse(readFileSync(join(import.meta.dirname, "baseline.json"), "utf8")) as {
		thresholds: Parameters<typeof compare>[2]
		vitals: Parameters<typeof compare>[0]
		latency: Parameters<typeof compare>[0]
	}
	const grown = (measurements: typeof stored.vitals, factor: number) =>
		Object.fromEntries(
			Object.entries(measurements).map(([name, metrics]) => [
				name,
				Object.fromEntries(Object.entries(metrics).map(([k, v]) => [k, v * factor])),
			])
		)
	const passing = (measurements: typeof stored.vitals, factor: number) =>
		compare(grown(measurements, factor), measurements, stored.thresholds)
			.filter(row => row.baseline !== 0 && row.status !== "fail")
			.map(row => `${row.name} ${row.metric}`)

	void it("still fail a 35% slower journey", () => {
		assert.deepEqual(passing(stored.vitals, 1.35), [])
	})

	void it("still fail an endpoint that takes twice as long", () => {
		assert.deepEqual(passing(stored.latency, 2), [])
	})
})

void describe("statistics", () => {
	void it("takes the median of the runs", () => {
		assert.equal(median([30, 10, 20]), 20)
		assert.equal(median([10, 20, 30, 40]), 25)
	})

	void it("takes percentiles by nearest rank", () => {
		const samples = Array.from({ length: 100 }, (_, i) => 100 - i)
		assert.equal(percentile(samples, 50), 50)
		assert.equal(percentile(samples, 95), 95)
	})
})

void describe("bundle budgets", () => {
	void it("sums the compressed size of each route's first-load chunks", () => {
		const web = mkdtempSync(join(tmpdir(), "perf-"))
		try {
			mkdirSync(join(web, ".next/diagnostics"), { recursive: true })
			mkdirSync(join(web, ".next/static/chunks"), { recursive: true })
			writeFileSync(join(web, ".next/static/chunks/a.js"), "a".repeat(10_000))
			writeFileSync(join(web, ".next/static/chunks/b.js"), "b".repeat(10_000))
			writeFileSync(
				join(web, ".next/diagnostics/route-bundle-stats.json"),
				JSON.stringify([
					{ route: "/one", firstLoadChunkPaths: [".next/static/chunks/a.js"] },
					{
						route: "/two",
						firstLoadChunkPaths: [".next/static/chunks/a.js", ".next/static/chunks/b.js"],
					},
				])
			)
			const sizes = readRouteSizes(web)
			assert.ok(sizes["/one"]! > 0 && sizes["/one"]! < 10_000)
			assert.ok(sizes["/two"]! > sizes["/one"]!)
		} finally {
			rmSync(web, { recursive: true, force: true })
		}
	})

	void it("refuses a build without per-route stats", () => {
		assert.throws(() => readRouteSizes(join(tmpdir(), "no-such-build")), /route-bundle-stats/)
	})

	void it("budgets each route at its size plus 10%", () => {
		assert.deepEqual(budgetsFrom({ "/b": 1000, "/a": 101 }), { "/a": 112, "/b": 1100 })
	})

	void it("fails a route over budget, and a route with no budget", () => {
		const { failures } = checkBudgets({ "/a": 111, "/b": 90, "/new": 5 }, { "/a": 110, "/b": 100 })
		assert.deepEqual(
			failures.map(f => f.split(":")[0]),
			["/a", "/new"]
		)
	})

	void it("passes a route at its budget", () => {
		assert.deepEqual(checkBudgets({ "/a": 110 }, { "/a": 110 }).failures, [])
	})

	void it("fails a budget for a route the build no longer has", () => {
		const { failures } = checkBudgets({ "/a": 10 }, { "/a": 110, "/gone": 100 })
		assert.deepEqual(
			failures.map(f => f.split(":")[0]),
			["/gone"]
		)
	})

	void it("fails an empty measurement rather than passing it", () => {
		assert.ok(checkBudgets({}, { "/a": 110 }).failures.length > 0)
	})
})

void describe("latency procedures", () => {
	void it("resolves a listed name to its contract route", () => {
		assert.deepEqual(resolveProcedure("health.check"), { method: "GET", path: "/v1/health" })
		assert.equal(resolveProcedure("rbac.users.list").method, "GET")
	})

	void it("rejects a name the contract does not have", () => {
		assert.throws(() => resolveProcedure("todo.nothing"), /todo\.nothing/)
	})
})

void it("a first run lists its numbers and says nothing was compared", () => {
	const table = renderUncompared("Web vitals", { login: { lcp: 300 } })
	assert.match(table, /no stored baseline yet/)
	assert.match(table, /\| login \| lcp \| 300 \|/)
})

void it("the staging baseline allows more noise than the local one", () => {
	const read = (name: string) =>
		(
			JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8")) as {
				thresholds: { fail: number; floors: Record<string, number> }
			}
		).thresholds
	const local = read("baseline.json")
	const staging = read("baseline.staging.json")
	assert.ok(staging.fail > local.fail)
	for (const metric of ["lcp", "tbt"]) assert.ok(staging.floors[metric]! > local.floors[metric]!)
})
