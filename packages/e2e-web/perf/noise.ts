/**
 * Two things make a timing move with no code change: the machine is faster or
 * slower than the one the baseline came from, and single measurements jitter.
 */
import { createHash } from "node:crypto"

import { median, type Measurements, type Row } from "./compare.ts"

/** Metrics that scale with CPU speed. LCP follows the fixed network profile. */
const CPU_BOUND = new Set(["tbt", "p50", "p95"])

const ROUNDS = 9
const ITEMS = 100_000

/** Milliseconds this machine takes for a fixed piece of work, the median of several. */
export function calibrate(): number {
	const times = Array.from({ length: ROUNDS }, () => {
		const start = performance.now()
		const hash = createHash("sha256")
		for (let i = 0; i < ITEMS; i++) {
			hash.update(JSON.stringify(JSON.parse(`{"id":${i},"title":"calibration","done":false}`)))
		}
		hash.digest("hex")
		return performance.now() - start
	})
	return Math.round(median(times) * 10) / 10
}

/** How much slower than the baseline's machine this one is, limited to 0.5 to 2. */
export function speedFactor(current: number, baseline: number | undefined): number {
	if (!baseline) return 1
	return Math.min(2, Math.max(0.5, current / baseline))
}

/** CPU-bound timings as the baseline's machine would have measured them. */
export function normalise(measurements: Measurements, factor: number): Measurements {
	return Object.fromEntries(
		Object.entries(measurements).map(([name, metrics]) => [
			name,
			Object.fromEntries(
				Object.entries(metrics).map(([metric, value]) => [
					metric,
					CPU_BOUND.has(metric) ? Math.round((value / factor) * 10) / 10 : value,
				])
			),
		])
	)
}

/** A regression counts only if a second measurement shows it too; otherwise it warns. */
export function confirm(first: Row[], second: Row[]): Row[] {
	const failed = new Set(
		first.filter(row => row.status === "fail").map(row => `${row.name} ${row.metric}`)
	)
	return second.map(row => {
		const disagrees = failed.has(`${row.name} ${row.metric}`) !== (row.status === "fail")
		return disagrees && row.status !== "missing" ? { ...row, status: "warn" } : row
	})
}
