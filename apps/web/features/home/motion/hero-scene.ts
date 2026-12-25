import { mover } from "@/core/motion/mover"
import { scrub } from "@/core/motion/scrub"
import type { Stage } from "@/core/motion/use-scene"

import { all, between } from "./measure"
import { relayRun } from "./relay-run"

/** The baton sets off round the bend, and the title's two lines drift apart behind it. */
export function heroScene(stage: Stage) {
	const lines = all(stage.root, "[data-hero-title] > span")
	const drift = lines.map(line => mover(line))
	const measureRun = relayRun(stage.root)
	const depth = stage.isWide ? 1 : 0.6
	let run = measureRun()

	scrub(stage, {
		id: "hero",
		trigger: stage.root.querySelector(".relay-hero"),
		start: 0,
		end: "bottom top",
		measure: () => {
			run = measureRun()
		},
		parts: [
			{
				rest: 0,
				render: (_, scroll) => {
					const { path, dash, dashAtEdge, at } = run.hero
					const length = dash + (dashAtEdge - dash) * between(0, run.edge / 2, scroll)
					path.style.strokeDasharray = `${length} 9999`
					path.style.strokeDashoffset = `${length / 2 - at(scroll)}`
				},
			},
			{
				rest: 0,
				lag: 0.4,
				render: progress => {
					const x = (window.innerWidth / 100) * progress * depth
					const y = (window.innerHeight / 100) * progress * depth
					drift[0]?.({ x: -9 * x, y: -12 * y })
					drift[1]?.({ x: 3 * x, y: -5 * y })
				},
			},
		],
	})

	return () => {
		for (const path of all(stage.root, "[data-hero-baton]")) {
			path.style.removeProperty("stroke-dasharray")
			path.style.removeProperty("stroke-dashoffset")
		}
	}
}
