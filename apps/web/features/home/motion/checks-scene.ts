import { scrub } from "@/core/motion/scrub"
import type { Stage } from "@/core/motion/use-scene"

import { all, between, lengthAtX, pageTop } from "./measure"

const markCleared = (element: HTMLElement | SVGElement, isCleared: boolean) => {
	if (isCleared) element.dataset.cleared = ""
	else delete element.dataset.cleared
}

/** The baton jumps six hurdles, and each bar it clears lights up. */
export function checksScene(stage: Stage) {
	const section = stage.root.querySelector<HTMLElement>(".relay-hurdles")!
	const items = all(section, "li")

	if (stage.isWide) {
		const drawing = section.querySelector("svg")!
		const path = section.querySelector<SVGPathElement>("[data-jump]")!
		const hurdles = Array.from(section.querySelectorAll<SVGGElement>("[data-hurdle]"))
		const style = getComputedStyle(path)
		const half = Number(style.getPropertyValue("--dash")) / 2
		const resting = Number(style.getPropertyValue("--at")) + half
		const step = drawing.viewBox.baseVal.width / hurdles.length
		const finish = lengthAtX(path, drawing.viewBox.baseVal.width - 34)
		const landings = hurdles.map((_, index) => lengthAtX(path, step * (index + 0.5) + 30))

		scrub(stage, {
			id: "checks",
			trigger: drawing,
			start: "top 85%",
			end: "bottom 48%",
			parts: [
				{
					rest: resting / finish,
					render: progress => {
						const at = progress * finish
						path.style.strokeDashoffset = `${half - at}`
						hurdles.forEach((hurdle, index) => markCleared(hurdle, at > landings[index]!))
					},
				},
			],
		})
		return () => {
			path.style.removeProperty("stroke-dashoffset")
			for (const hurdle of hurdles) markCleared(hurdle, false)
		}
	}

	let tops: number[] = []
	scrub(stage, {
		id: "checks",
		trigger: section,
		start: "top 90%",
		end: "bottom 40%",
		measure: () => {
			tops = items.map(pageTop)
		},
		parts: [
			{
				rest: 0,
				render: (progress, scroll) => {
					const line = scroll + window.innerHeight * 0.6
					items.forEach((item, index) =>
						markCleared(item, between(0, 1, progress) > 0 && line > tops[index]!)
					)
				},
			},
		],
	})
	return () => {
		for (const item of items) markCleared(item, false)
	}
}
