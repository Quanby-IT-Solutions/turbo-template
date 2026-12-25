import { mover } from "@/core/motion/mover"
import { scrub } from "@/core/motion/scrub"
import type { Stage } from "@/core/motion/use-scene"

import { all, between, pageTop } from "./measure"

/** The baton runs down the list, and each file steps out as it goes by. */
export function commandsScene(stage: Stage) {
	const list = stage.root.querySelector<HTMLElement>("[data-gen]")!
	const baton = list.querySelector<HTMLElement>("[data-gen-baton]")!
	const files = all(list, "[data-gen-file]")
	const run = mover(baton)
	const step = files.map(file => mover(file))
	const reach = stage.isWide ? 36 : 14
	let distance = 0
	let marks: number[] = []

	scrub(stage, {
		id: "commands",
		trigger: list,
		start: "top 70%",
		end: "bottom 62%",
		measure: () => {
			distance = list.offsetHeight - baton.offsetHeight
			marks = files.map(file => (pageTop(file) - pageTop(list)) / list.offsetHeight)
		},
		parts: [
			{
				render: progress => {
					run({ y: (progress - 1) * distance })
					files.forEach((file, index) => {
						const written = between(marks[index]! - 0.1, marks[index]! + 0.04, progress)
						step[index]?.({ x: (written - 1) * reach })
						if (written === 1) delete file.dataset.waiting
						else file.dataset.waiting = ""
					})
				},
			},
		],
	})

	return () => {
		for (const file of files) delete file.dataset.waiting
	}
}
