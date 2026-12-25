import { gsap } from "@/core/motion/gsap"
import { mover } from "@/core/motion/mover"
import { scrub } from "@/core/motion/scrub"
import type { Stage } from "@/core/motion/use-scene"

import { all, between, isHeld, pageTop } from "./measure"

/** The baton is handed along: contract, then API, then web. Each code sheet lands as its turn comes. */
export function contractScene(stage: Stage) {
	const section = stage.root.querySelector<HTMLElement>(".relay-contract")!
	const hold = section.querySelector<HTMLElement>(".relay-contract-hold")!
	const view = section.querySelector<HTMLElement>("[data-baton-view]")!
	const baton = section.querySelector<HTMLElement>("[data-big-baton]")!
	const legs = all(baton, "[data-leg]")
	const sheets = legs.map(leg => leg.querySelector("figure")!)
	const land = sheets.map(sheet => mover(sheet))

	if (!isHeld(hold)) {
		let middles: number[] = []
		scrub(stage, {
			id: "contract",
			trigger: view,
			start: "top bottom",
			end: "bottom 40%",
			measure: () => {
				middles = legs.map(leg => pageTop(leg) + leg.offsetHeight / 2)
			},
			parts: [
				{
					render: (_, scroll) => {
						const height = window.innerHeight
						middles.forEach((middle, index) => {
							const away = between(height * 0.6, height * 1.1, middle - scroll)
							land[index]?.({ y: away * 28, rotation: away * 3 })
						})
					},
				},
			],
		})
		return
	}

	// The scroller would fight the page for the same movement.
	gsap.set(view, { overflowX: "clip" })
	view.scrollLeft = 0
	const slide = mover(baton)
	const layout = { top: 0, height: 1, hold: 1, width: 1, distance: 0, middles: [0] }

	scrub(stage, {
		id: "contract",
		trigger: section,
		start: "top bottom",
		end: "bottom bottom",
		measure: () => {
			const left = baton.getBoundingClientRect().left
			layout.top = pageTop(section)
			layout.height = window.innerHeight
			layout.hold = section.offsetHeight - hold.offsetHeight
			layout.width = view.clientWidth
			layout.distance = baton.offsetWidth + 2 * baton.offsetLeft - layout.width
			layout.middles = legs.map(leg => {
				const box = leg.getBoundingClientRect()
				return box.left - left + baton.offsetLeft + box.width / 2
			})
		},
		parts: [
			{
				rest: () => layout.height / (layout.height + layout.hold),
				render: (_, scroll) => {
					const { top, height, hold: held, width, distance, middles } = layout
					const arriving = 1 - between(top - height, top, scroll)
					const x = arriving * width * 0.3 - between(0.03, 0.96, (scroll - top) / held) * distance
					slide({ x })
					middles.forEach((middle, index) => {
						const away = between(0.55, 1.15, (middle + x) / width)
						land[index]?.({ x: away * width * 0.07, rotation: away * 4 })
					})
				},
			},
		],
	})
}
