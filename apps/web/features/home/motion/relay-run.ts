import { all, lengthAtX, pageTop, risingCurve } from "./measure"

/**
 * To the middle of the lane's right line and inside its bottom one, unrounded:
 * half a pixel shows where the two sections meet.
 */
function innerSize(element: HTMLElement) {
	const { width, height } = element.getBoundingClientRect()
	const { borderRightWidth, borderBottomWidth } = getComputedStyle(element)
	return {
		width: width - Number.parseFloat(borderRightWidth) / 2,
		height: height - Number.parseFloat(borderBottomWidth),
	}
}

/**
 * One baton runs through the hero and out of the bottom of it. The apps section
 * starts there with three batons on top of each other in the middle lane, and
 * the outer two move over to their own. The reader sees one baton become three.
 *
 * Both sections draw from the curves below, so the baton is in one piece while
 * it crosses the edge between them. Distances are in pixels from that edge.
 */
export function relayRun(root: HTMLElement) {
	const hero = root.querySelector<HTMLElement>(".relay-hero")!
	const lanes = all(root, ".relay-lane")
	const tracks = all(hero, ".relay-hero-track")

	return () => {
		const view = window.innerHeight
		const edge = pageTop(hero) + hero.offsetHeight

		// The hero: along the top, round the bend and down.
		const track = tracks.find(item => item.getBoundingClientRect().width > 0)!
		const heroPath = track.querySelector<SVGPathElement>("[data-hero-baton]")!
		const drawing = (track as unknown as SVGSVGElement).viewBox.baseVal
		const scale = track.getBoundingClientRect().width / drawing.width
		const style = getComputedStyle(heroPath)
		const dash = Number(style.getPropertyValue("--dash"))
		const start = Number(style.getPropertyValue("--at")) + dash / 2
		const total = heroPath.getTotalLength()
		const straightX = heroPath.getPointAtLength(total).x
		const bend = lengthAtX(heroPath, straightX - 0.5)
		const edgeLength = total - (drawing.height - hero.offsetHeight / scale)

		// It starts where the page shows it, then stays about halfway down the window.
		const shared = [
			[0, (start - edgeLength) * scale],
			[view * 0.22, (bend - edgeLength) * scale + view * 0.1],
			[edge - view * 0.5, 0],
			[edge - view * 0.3, view * 0.3],
		] as const

		const runs = lanes.map(lane => {
			const { width, height } = innerSize(lane)
			const baton = lane.querySelector<HTMLElement>("[data-lane-baton]")!
			const path = lane.querySelector<SVGPathElement>("[data-lane-run]")!
			const { width: batonWidth, height: thickness } = baton.getBoundingClientRect()
			const gauge = batonWidth / 3
			const length = batonWidth - thickness
			const lead = gauge * 3
			const x = width - gauge / 2
			const middleX = innerSize(lanes[1]!).width - gauge / 2
			const corner = height - gauge * 2
			const radius = gauge * 1.5
			const finish = baton.offsetLeft + thickness / 2
			path.setAttribute(
				"d",
				`M${x} ${-lead}V${corner}A${radius} ${radius} 0 0 1 ${x - radius} ${height - gauge / 2}H${finish}`
			)
			path.style.strokeWidth = `${thickness}px`
			path.style.strokeDasharray = `${length} 99999`

			const end = path.getTotalLength()
			const turn = end - (x - radius - finish) - (radius * Math.PI) / 2 - lead
			const split = shared[3][0]
			const turnAt = Math.max(split + view * 0.12, edge + corner - view * 0.74)
			const restAt = Math.max(turnAt + view * 0.3, edge + height - view * 0.42)
			return {
				/** How far the middle lane is, and while which part of the page it moves over from there. */
				offset: middleX - x,
				leavesAt: edge - view * 0.45,
				joinsAt: edge - view * 0.31,
				turnAt,
				restAt,
				length,
				/** Where the middle of the baton is, for a scroll position. */
				at: risingCurve([...shared, [turnAt, turn], [restAt, end - lead - length / 2]]),
				lead,
			}
		})

		return {
			edge,
			runs,
			hero: {
				path: heroPath,
				dash,
				dashAtEdge: runs[1]!.length / scale,
				/** The same, in units of the hero's drawing. */
				at: (scroll: number) => edgeLength + runs[1]!.at(scroll) / scale,
			},
		}
	}
}
