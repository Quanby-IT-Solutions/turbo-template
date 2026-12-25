export const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/** How far `value` is from `from` to `to`, held at both ends. */
export const between = (from: number, to: number, value: number) =>
	clamp01((value - from) / (to - from))

export const pageTop = (element: Element) => element.getBoundingClientRect().top + window.scrollY

export const all = (root: ParentNode, selector: string) =>
	Array.from(root.querySelectorAll<HTMLElement>(selector))

export const allPaths = (root: ParentNode, selector: string) =>
	Array.from(root.querySelectorAll<SVGPathElement>(selector))

/** The CSS keeps some scenes on screen while the page scrolls. It decides, the script only looks. */
export const isHeld = (element: Element) => getComputedStyle(element).position === "sticky"

/** The length at which a path first reaches `x`. The path must never turn back. */
export function lengthAtX(path: SVGPathElement, x: number) {
	let low = 0
	let high = path.getTotalLength()
	for (let step = 0; step < 24; step++) {
		const middle = (low + high) / 2
		if (path.getPointAtLength(middle).x < x) low = middle
		else high = middle
	}
	return high
}

/**
 * A smooth curve through points that only go up, which never goes back between
 * them, so a baton on it can't reverse. It comes to a stop at the last point.
 */
export function risingCurve(points: readonly (readonly [number, number])[]) {
	const slopes = points.slice(1).map(([x, y], index) => {
		const [x0, y0] = points[index]!
		return (y - y0) / (x - x0)
	})
	const tangents = points.map((_, index) => {
		const before = slopes[index - 1]
		const after = slopes[index]
		if (after === undefined) return 0
		if (before === undefined) return after
		return before + after === 0 ? 0 : (2 * before * after) / (before + after)
	})
	return (x: number) => {
		if (x <= points[0]![0]) return points[0]![1]
		const index = points.findIndex(([end]) => x < end)
		if (index === -1) return points.at(-1)![1]
		const [x0, y0] = points[index - 1]!
		const [x1, y1] = points[index]!
		const width = x1 - x0
		const t = (x - x0) / width
		return (
			y0 * (1 + 2 * t) * (1 - t) ** 2 +
			tangents[index - 1]! * width * t * (1 - t) ** 2 +
			y1 * t * t * (3 - 2 * t) +
			tangents[index]! * width * t * t * (t - 1)
		)
	}
}
