import { gsap } from "@/core/motion/gsap"
import { mover } from "@/core/motion/mover"
import { scrub } from "@/core/motion/scrub"
import type { Stage } from "@/core/motion/use-scene"

import { all, allPaths, between } from "./measure"
import { relayRun } from "./relay-run"

/** One baton comes down from the hero, becomes three, and each runs in under its own app. */
export function appsScene(stage: Stage) {
	const section = stage.root.querySelector<HTMLElement>(".relay-apps")!
	const paths = allPaths(section, "[data-lane-run]")
	const names = all(section, "[data-app-name]")
	const captures = all(section, ".relay-app").map(app => all(app, "[data-capture]"))
	const measureRun = relayRun(stage.root)
	let { runs } = measureRun()
	const ease = gsap.parseEase("sine.inOut")
	section.dataset.running = ""

	paths.forEach((path, index) => {
		const lean = mover(names[index]!)
		const moveOver = mover(path)
		const rise = captures[index]!.map(capture => mover(capture))
		scrub(stage, {
			id: `apps-${index}`,
			trigger: section,
			start: "top bottom",
			end: () => {
				runs = measureRun().runs
				return runs[index]!.restAt
			},
			parts: [
				{
					render: (_, scroll) => {
						const { at, lead, length, offset, leavesAt, joinsAt, turnAt, restAt } = runs[index]!
						path.style.strokeDashoffset = `${length / 2 - lead - at(scroll)}`
						moveOver({ x: offset * (1 - ease(between(leavesAt, joinsAt, scroll))) })
						const away = 1 - between(turnAt + (restAt - turnAt) * 0.2, restAt, scroll)
						captures[index]!.forEach((capture, order) => {
							rise[order]?.({ y: capture.offsetHeight * (0.42 + 0.2 * order) * away })
						})
						lean({ scaleX: 1 - 0.2 * away, skewX: -12 * away })
					},
				},
			],
		})
	})

	return () => {
		delete section.dataset.running
	}
}
