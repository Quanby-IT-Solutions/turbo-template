import { agents, checks } from "./landing-facts"

/**
 * The two drawings a scene runs along, with the lengths it needs. They are
 * worked out here because asking the browser, point by point, blocks a slow
 * device for hundreds of milliseconds.
 */

const STEP = 200
const GROUND = 250
const TOP = 92
/** Where the ground line starts, and how far before a hurdle the jump does. */
const START = -120
const TAKEOFF = 74

export const hurdleX = (index: number) => STEP * index + STEP / 2

/** Along the ground, then a jump over each hurdle. */
export const hurdleRoute = `${checks.reduce((path, _, index) => {
	const x = hurdleX(index)
	return `${path}H${x - TAKEOFF}C${x - 40} ${GROUND} ${x - 36} ${TOP} ${x} ${TOP}S${x + 40} ${GROUND} ${x + TAKEOFF} ${GROUND}`
}, `M ${START} ${GROUND}`)}H1320`

/** Length of the way down from the top of a jump, as far as `reach` past the hurdle. */
function descent(reach: number) {
	const SAMPLES = 200
	const at = (t: number, a: number, b: number, c: number, d: number) =>
		(1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d
	let [x, y, length] = [0, TOP, 0]
	for (let step = 1; step <= SAMPLES && x < reach; step++) {
		const t = step / SAMPLES
		const nextX = at(t, 0, 36, 40, TAKEOFF)
		const nextY = at(t, TOP, TOP, GROUND, GROUND)
		length += Math.hypot(nextX - x, nextY - y)
		x = nextX
		y = nextY
	}
	return length
}

/** The way up mirrors the way down. */
const jump = descent(TAKEOFF)
const lengthPast = (index: number, reach: number) =>
	hurdleX(0) - TAKEOFF - START + index * (STEP - 2 * TAKEOFF + 2 * jump) + jump + descent(reach)

/** How far along the route the baton has cleared each hurdle. */
export const hurdleLandings = checks.map((_, index) => Math.round(lengthPast(index, 30)))
/** How far along it is when it leaves the drawing. */
export const hurdleFinish = Math.round(lengthPast(checks.length - 1, 66))

const MIDDLE = 270
const RADIUS = 30

/** One source on the left, nine lanes out of it. Drawn in a 600 by 540 box, 60 per lane. */
export const fanLanes = agents.map((agent, index) => {
	const y = 30 + index * 60
	if (y === MIDDLE) return { id: agent.id, d: `M0 ${MIDDLE}H600`, across: 600, down: 0, bends: 0 }
	// The outermost lane turns off first, so no lane ever crosses another.
	const x = 90 + (4 - Math.abs(index - 4)) * 62
	const turn = y < MIDDLE ? 1 : -1
	const sweep = turn === 1 ? 0 : 1
	return {
		id: agent.id,
		d: `M0 ${MIDDLE}H${x - RADIUS}A${RADIUS} ${RADIUS} 0 0 ${sweep} ${x} ${MIDDLE - turn * RADIUS}V${y + turn * RADIUS}A${RADIUS} ${RADIUS} 0 0 ${1 - sweep} ${x + RADIUS} ${y}H600`,
		across: 600 - 2 * RADIUS,
		down: Math.abs(MIDDLE - y) - 2 * RADIUS,
		bends: 2,
	}
})

/** A lane's length on screen, where the drawing is stretched by two different scales. */
export function fanLength(
	lane: { across: number; down: number; bends: number },
	scaleX: number,
	scaleY: number
) {
	const a = RADIUS * scaleX
	const b = RADIUS * scaleY
	// Ramanujan's approximation of a quarter of an ellipse.
	const quarter = (Math.PI / 4) * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)))
	return lane.across * scaleX + lane.down * scaleY + lane.bends * quarter
}
