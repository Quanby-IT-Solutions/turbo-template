import { mover } from "@/core/motion/mover"
import { scrub } from "@/core/motion/scrub"
import type { Stage } from "@/core/motion/use-scene"

import { all, allPaths, between } from "./measure"

const SAMPLES = 80

/** The drawing is stretched but its lines are not, so dashes need the length on screen. */
function lengthOnScreen(path: SVGPathElement, scaleX: number, scaleY: number) {
	const total = path.getTotalLength()
	let length = 0
	let last = path.getPointAtLength(0)
	for (let step = 1; step <= SAMPLES; step++) {
		const next = path.getPointAtLength((total * step) / SAMPLES)
		length += Math.hypot((next.x - last.x) * scaleX, (next.y - last.y) * scaleY)
		last = next
	}
	return length
}

/** Nine lanes run out of one folder, the middle one first, and each brings its agent in. */
export function agentsScene(stage: Stage) {
	const fan = stage.root.querySelector<HTMLElement>(".relay-fan")!
	const drawing = fan.querySelector("svg")!
	const paths = allPaths(fan, "[data-fan]")
	const names = all(fan, "[data-agent]")
	const middle = (paths.length - 1) / 2
	const bringIn = names.map(name => mover(name, { opacity: 1 }))
	let lengths: number[] = []
	// Short enough that a waiting name stays clear of its line.
	const shift = stage.isWide ? 20 : 9

	scrub(stage, {
		id: "agents",
		trigger: fan,
		start: "top 95%",
		end: "center 58%",
		measure: () => {
			const box = drawing.getBoundingClientRect()
			const { width, height } = drawing.viewBox.baseVal
			lengths = paths.map(path => lengthOnScreen(path, box.width / width, box.height / height) + 2)
			paths.forEach((path, index) => {
				path.style.strokeDasharray = `${lengths[index]} 9999`
			})
		},
		parts: [
			{
				render: progress => {
					paths.forEach((path, index) => {
						const start = Math.abs(index - middle) * 0.09
						const drawn = between(start, start + 0.46, progress)
						path.style.strokeDashoffset = `${lengths[index]! * (1 - drawn)}`
						const arrived = between(start + 0.34, start + 0.6, progress)
						bringIn[index]?.({ x: (arrived - 1) * shift, opacity: 0.65 + 0.35 * arrived })
					})
				},
			},
		],
	})

	return () => {
		for (const path of paths) {
			path.style.removeProperty("stroke-dasharray")
			path.style.removeProperty("stroke-dashoffset")
		}
	}
}
