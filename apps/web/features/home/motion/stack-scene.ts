import { mover } from "@/core/motion/mover"
import { scrub } from "@/core/motion/scrub"
import type { Stage } from "@/core/motion/use-scene"

import { all, between, pageTop } from "./measure"

/** How far down the window a row is when it has settled. */
const SETTLED_AT = 0.62

/** Three rows come in from opposite sides, and settle while there is time to read them. */
export function stackScene(stage: Stage) {
	const section = stage.root.querySelector<HTMLElement>(".relay-stack")!
	const rows = all(section, "[data-stack-row]")
	const reach = stage.isWide ? 0.34 : 0.16
	let ranges: { from: number; to: number }[] = []

	scrub(stage, {
		id: "stack",
		trigger: section,
		start: "top bottom",
		end: `bottom ${SETTLED_AT * 100}%`,
		measure: () => {
			ranges = rows.map(row => ({
				from: pageTop(row) - window.innerHeight,
				to: pageTop(row) + row.offsetHeight / 2 - window.innerHeight * SETTLED_AT,
			}))
		},
		parts: rows.map((row, index) => {
			// The names move, the lines they run along do not.
			const names = all(row, "li").map(name => mover(name))
			const side = index === 1 ? -1 : 1
			return {
				lag: 0.4,
				render: (_: number, scroll: number) => {
					const { from, to } = ranges[index]!
					const x = side * (1 - between(from, to, scroll)) * reach * window.innerWidth
					for (const slide of names) slide({ x })
				},
			}
		}),
	})
}
