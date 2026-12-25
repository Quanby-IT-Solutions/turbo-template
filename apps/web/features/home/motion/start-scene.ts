import { mover } from "@/core/motion/mover"
import { scrub } from "@/core/motion/scrub"
import type { Stage } from "@/core/motion/use-scene"

import { all } from "./measure"

/** Every number leaves from the edge of the page, and walks up to its own mark. */
export function startScene(stage: Stage) {
	const steps = all(stage.root, "[data-step]")
	steps.forEach((step, index) => {
		const number = step.querySelector<HTMLElement>("[data-step-number]")!
		const walk = mover(number)
		let distance = 0
		scrub(stage, {
			id: `start-${index}`,
			trigger: step,
			start: "top 100%",
			end: "clamp(center 78%)",
			measure: () => {
				distance = number.offsetLeft + number.offsetWidth * (stage.isWide ? 0.3 : 0)
			},
			parts: [{ lag: 0.4, render: progress => walk({ x: (progress - 1) * distance }) }],
		})
	})
}
