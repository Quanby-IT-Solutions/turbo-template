import { describe, expect, it } from "vitest"

import { fanLanes, fanLength, hurdleFinish, hurdleLandings } from "./drawings"

describe("drawing lengths", () => {
	it("puts the baton past each hurdle in turn, then out of the drawing", () => {
		const gaps = hurdleLandings.slice(1).map((at, index) => at - hurdleLandings[index]!)
		expect(new Set(gaps.map(gap => Math.round(gap / 2))).size).toBe(1)
		expect(hurdleFinish).toBeGreaterThan(hurdleLandings.at(-1)!)
	})

	it("adds up a lane that is not stretched", () => {
		const outer = fanLanes[0]!
		expect(fanLength(outer, 1, 1)).toBeCloseTo(540 + 180 + 30 * Math.PI, 3)
		expect(fanLength(fanLanes[4]!, 2, 1)).toBe(1200)
	})
})
