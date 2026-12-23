import { readFileSync } from "node:fs"
import { join } from "node:path"
import { gzipSync } from "node:zlib"

/** Bytes by route. */
export type RouteSizes = Record<string, number>

type RouteStats = { route: string; firstLoadChunkPaths: string[] }

const HEADROOM = 1.1

/** The gzipped first-load JavaScript of each route in a production build of `webDir`. */
export function readRouteSizes(webDir: string): RouteSizes {
	const stats = JSON.parse(
		readFileSync(join(webDir, ".next/diagnostics/route-bundle-stats.json"), "utf8")
	) as RouteStats[]
	const sizes = new Map<string, number>()
	const gzipped = (chunk: string) => {
		const size = sizes.get(chunk) ?? gzipSync(readFileSync(join(webDir, chunk))).length
		sizes.set(chunk, size)
		return size
	}
	return Object.fromEntries(
		stats.map(({ route, firstLoadChunkPaths }) => [
			route,
			firstLoadChunkPaths.reduce((total, chunk) => total + gzipped(chunk), 0),
		])
	)
}

export function budgetsFrom(sizes: RouteSizes): RouteSizes {
	return Object.fromEntries(
		Object.keys(sizes)
			.sort()
			// Rounded first: 1000 * 1.1 is 1100.0000000000002, which must not round up to 1101.
			.map(route => [route, Math.ceil(Math.round(sizes[route]! * HEADROOM * 1000) / 1000)])
	)
}

export function checkBudgets(sizes: RouteSizes, budgets: RouteSizes) {
	const failures =
		Object.keys(sizes).length === 0 ? ["(build): no routes were measured"] : ([] as string[])
	for (const route of Object.keys(budgets).sort()) {
		if (!(route in sizes)) failures.push(`${route}: has a budget but the build has no such route`)
	}
	const rows = Object.keys(sizes)
		.sort()
		.map(route => {
			const size = sizes[route]!
			const budget = budgets[route]
			if (budget === undefined) failures.push(`${route}: no budget for this route`)
			else if (size > budget)
				failures.push(`${route}: ${size} bytes is over its budget of ${budget}`)
			return { route, size, budget: budget ?? null }
		})
	return { rows, failures }
}
