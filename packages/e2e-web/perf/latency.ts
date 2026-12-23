import { v1Contract } from "@repo/contracts"

import { median, percentile, type Measurements } from "./compare.ts"

type Route = { method: string; path: string }

/** The HTTP route of a procedure named like `rbac.users.list`. */
export function resolveProcedure(name: string): Route {
	let node: unknown = v1Contract
	for (const key of name.split(".")) node = (node as Record<string, unknown> | undefined)?.[key]
	const route = (node as { "~orpc"?: { route?: Partial<Route> } } | undefined)?.["~orpc"]?.route
	if (!route?.method || !route.path) throw new Error(`No procedure named ${name} in the contract`)
	return { method: route.method, path: route.path }
}

const RUNS = 3
const SAMPLES = 200
const WARMUP = 5

const round = (value: number) => Math.round(value * 10) / 10

/** p50 and p95 in milliseconds, each the median of three runs of sequential requests. */
export async function measureLatency(
	names: string[],
	apiUrl: string,
	cookie: string
): Promise<Measurements> {
	const results: Measurements = {}
	for (const name of names) {
		const { method, path } = resolveProcedure(name)
		if (method !== "GET") throw new Error(`${name} is ${method}; only reads are measured`)
		const time = async () => {
			const start = performance.now()
			const response = await fetch(`${apiUrl}${path}`, { headers: { cookie } })
			await response.arrayBuffer()
			if (!response.ok) throw new Error(`${name} answered ${response.status}`)
			return performance.now() - start
		}
		for (let i = 0; i < WARMUP; i++) await time()
		const p50: number[] = []
		const p95: number[] = []
		for (let run = 0; run < RUNS; run++) {
			const samples: number[] = []
			for (let i = 0; i < SAMPLES; i++) samples.push(await time())
			p50.push(percentile(samples, 50))
			p95.push(percentile(samples, 95))
		}
		results[name] = { p50: round(median(p50)), p95: round(median(p95)) }
	}
	return results
}
