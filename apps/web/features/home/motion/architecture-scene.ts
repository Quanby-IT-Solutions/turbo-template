import { gsap } from "@/core/motion/gsap"
import { scrub } from "@/core/motion/scrub"
import { trackPointer } from "@/core/motion/track-pointer"
import type { Stage } from "@/core/motion/use-scene"

import { all, between, isHeld } from "./measure"

const LEAN_DEGREES = 4
const DONE = 0.62

/**
 * A flat track, seen from above, tips over and opens into a stadium. The rim goes
 * first and draws the rest up after it, so an outer lane is never below an inner one.
 */
export function architectureScene(stage: Stage) {
	const section = stage.root.querySelector<HTMLElement>(".relay-arch")!
	const held = isHeld(section.querySelector(".relay-arch-hold")!)
	const figure = section.querySelector<HTMLElement>(".relay-stage")!
	const plane = section.querySelector<HTMLElement>("[data-stage]")!
	const tiers = all(section, ".relay-tier")
	const ringsOf = (tier: string) => all(plane, `[data-ring][data-tier="${tier}"]`).reverse()

	const timeline = gsap
		.timeline({ paused: true, defaults: { ease: "sine.inOut" } })
		.fromTo(plane, { "--relay-tilt": 0 }, { "--relay-tilt": 1, "duration": 0.32 }, 0)
	const rise = (tier: string, at: number, duration: number) =>
		timeline.fromTo(
			ringsOf(tier),
			{ "--relay-raise": 0 },
			{ "--relay-raise": 1, duration, "stagger": 0.02 },
			at
		)
	rise("apps", 0.2, 0.2)
	rise("packages", 0.3, 0.2)
	rise("tooling", 0.46, 0.12)
	// It drops into place under the last tier, and stays clear of the text below until then.
	timeline.fromTo(plane, { "--relay-drop": 0 }, { "--relay-drop": 1, "duration": 0.26 }, 0.34)
	timeline.set({}, {}, 1)

	const lean = { x: 0, y: 0, strength: 0 }
	const drawLean = () => {
		plane.style.setProperty("--relay-lean-x", `${lean.x * lean.strength}deg`)
		plane.style.setProperty("--relay-lean-y", `${lean.y * lean.strength}deg`)
	}

	scrub(stage, {
		id: "architecture",
		trigger: held ? section : figure,
		start: held ? "top 30%" : "top 90%",
		end: held ? "bottom bottom" : "center 45%",
		parts: [
			{
				render: progress => {
					timeline.progress(progress)
					lean.strength = between(DONE, 0.7, progress)
					drawLean()
					if (!held) return
					const active =
						progress < 0.36
							? "apps"
							: progress < 0.48
								? "packages"
								: progress < DONE
									? "tooling"
									: null
					for (const tier of tiers) {
						if (tier.dataset.tier === active) tier.dataset.active = ""
						else delete tier.dataset.active
					}
				},
			},
		],
	})

	const options = { duration: 0.6, ease: "power3", onUpdate: drawLean }
	const leanX = gsap.quickTo(lean, "x", options)
	const leanY = gsap.quickTo(lean, "y", options)
	const stopTracking = stage.hasPointer
		? trackPointer(figure, {
				onMove: (x, y) => {
					leanX(-y * LEAN_DEGREES)
					leanY(x * LEAN_DEGREES)
				},
				onLeave: () => {
					leanX(0)
					leanY(0)
				},
			})
		: undefined

	return () => {
		stopTracking?.()
		for (const tier of tiers) delete tier.dataset.active
		plane.style.removeProperty("--relay-lean-x")
		plane.style.removeProperty("--relay-lean-y")
	}
}
