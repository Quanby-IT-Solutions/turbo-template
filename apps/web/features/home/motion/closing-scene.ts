import { gsap } from "@/core/motion/gsap"
import { mover } from "@/core/motion/mover"
import { scrub } from "@/core/motion/scrub"
import { trackPointer } from "@/core/motion/track-pointer"
import type { Stage } from "@/core/motion/use-scene"

import { between } from "./measure"

const PULL = 14

/** The baton runs in and stops where the reader can take it. */
export function closingScene(stage: Stage) {
	const section = stage.root.querySelector<HTMLElement>(".relay-finish")!
	const title = section.querySelector<HTMLElement>("h2")!
	const track = section.querySelector<HTMLElement>("[data-finish-track]")!
	const runner = section.querySelector<HTMLElement>("[data-finish-run]")!
	const baton = section.querySelector<HTMLElement>("[data-magnetic]")!
	const run = mover(runner)
	const widen = mover(title)
	const ease = gsap.parseEase("sine.out")
	let distance = 0

	scrub(stage, {
		id: "closing",
		trigger: section,
		start: "top 85%",
		endTrigger: track,
		end: "clamp(center 65%)",
		measure: () => {
			distance = runner.offsetLeft + runner.offsetWidth
		},
		parts: [
			{
				render: progress => {
					run({ x: (ease(progress) - 1) * distance })
					widen({ scaleX: 0.78 + 0.22 * between(0, 0.9, progress) })
				},
			},
		],
	})

	if (!stage.hasPointer) return
	// The wrapper belongs to the scroll, the link inside it to the pointer.
	const stopTracking = trackPointer(runner, {
		onMove: (x, y) => {
			gsap.to(baton, {
				x: x * PULL,
				y: y * PULL * 0.6,
				duration: 0.35,
				ease: "power3",
				overwrite: true,
			})
		},
		onLeave: () => {
			gsap.to(baton, { x: 0, y: 0, duration: 0.8, ease: "elastic.out(1, 0.45)", overwrite: true })
		},
	})
	return () => {
		stopTracking()
		gsap.killTweensOf(baton)
		gsap.set(baton, { clearProps: "transform" })
	}
}
