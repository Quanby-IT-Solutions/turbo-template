/** Metrics by subject: a journey or procedure name, then the metric name. */
export type Measurements = Record<string, Record<string, number>>

export type Thresholds = {
	/** Relative growth that warns, and relative growth that fails. */
	warn: number
	fail: number
	/**
	 * Smallest absolute change, per metric, that can fail a run or count as an
	 * improvement, to ride out runner noise. A warning needs no floor.
	 */
	floors: Record<string, number>
}

export type Status = "ok" | "improved" | "warn" | "fail" | "missing"

export type Row = {
	name: string
	metric: string
	baseline: number | null
	current: number | null
	status: Status
}

function judge(current: number, baseline: number, floor: number, thresholds: Thresholds): Status {
	const change = current - baseline
	if (change > floor && change > baseline * thresholds.fail) return "fail"
	if (change > baseline * thresholds.warn) return "warn"
	return -change > floor && -change > baseline * thresholds.warn ? "improved" : "ok"
}

export function compare(
	current: Measurements,
	baseline: Measurements,
	thresholds: Thresholds
): Row[] {
	const names = new Set([...Object.keys(baseline), ...Object.keys(current)])
	return [...names].flatMap(name => {
		const metrics = new Set([
			...Object.keys(baseline[name] ?? {}),
			...Object.keys(current[name] ?? {}),
		])
		return [...metrics].map((metric): Row => {
			const now = current[name]?.[metric] ?? null
			const then = baseline[name]?.[metric] ?? null
			const status =
				now === null || then === null
					? "missing"
					: judge(now, then, thresholds.floors[metric] ?? 0, thresholds)
			return { name, metric, baseline: then, current: now, status }
		})
	})
}

function change({ baseline, current }: Row): string {
	if (baseline === null || current === null || baseline === 0) return "n/a"
	const percent = Math.round(((current - baseline) / baseline) * 100)
	return `${percent > 0 ? "+" : ""}${percent}%`
}

export function renderTable(title: string, rows: Row[]): string {
	return [
		`### ${title}`,
		"",
		"| Name | Metric | Baseline | Now | Change | Status |",
		"|---|---|---:|---:|---:|---|",
		...rows.map(
			row =>
				`| ${row.name} | ${row.metric} | ${row.baseline ?? "none"} | ${row.current ?? "not measured"} | ${change(row)} | ${row.status} |`
		),
		"",
	].join("\n")
}

/** For a first run against an environment that has no stored numbers yet. */
export function renderUncompared(title: string, current: Measurements): string {
	return [
		`### ${title}: no stored baseline yet, nothing compared`,
		"",
		"| Name | Metric | Now |",
		"|---|---|---:|",
		...Object.entries(current).flatMap(([name, metrics]) =>
			Object.entries(metrics).map(([metric, value]) => `| ${name} | ${metric} | ${value} |`)
		),
		"",
	].join("\n")
}

export function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b)
	const middle = Math.floor(sorted.length / 2)
	return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

/** Nearest-rank percentile: the smallest sample with `rank`% of samples at or below it. */
export function percentile(values: number[], rank: number): number {
	const sorted = [...values].sort((a, b) => a - b)
	return sorted[Math.max(0, Math.ceil((rank / 100) * sorted.length) - 1)]!
}
