import { gsap, ScrollTrigger } from "./gsap"
import type { Stage } from "./use-scene"

type Part = {
	/** Draw the part for a progress from 0 to 1. `scroll` is the page position it stands for. */
	render: (progress: number, scroll: number) => void
	/** Seconds the part takes to catch up with the page. Only for depth layers. */
	lag?: number
	/** The progress that looks like the static page. */
	rest?: number | (() => number)
}

type Scrub = Pick<ScrollTrigger.StaticVars, "id" | "trigger" | "start" | "end" | "endTrigger"> & {
	parts: Part[]
	/** Read the layout here. It runs before the first render and after every layout change. */
	measure?: () => void
}

const SETTLE_SECONDS = 0.7

/**
 * Tie parts of a scene to the scroll position.
 *
 * The scenes load after the page does, so a reader may already be looking at
 * the static page halfway down. Then the parts ease from their resting state
 * into step with the page instead of jumping there.
 */
export function scrub({ isArriving }: Stage, { parts, measure, ...vars }: Scrub) {
	const range = { start: 0, end: 1 }

	const players = parts.map(({ render, lag = 0, rest = 1 }) => {
		const state = { at: 0, away: 0 }
		const draw = () => {
			const resting = typeof rest === "number" ? rest : rest()
			const progress = gsap.utils.interpolate(state.at, resting, state.away)
			render(progress, gsap.utils.interpolate(range.start, range.end, progress))
		}
		const follow = lag
			? gsap.quickTo(state, "at", { duration: lag, ease: "power3", onUpdate: draw })
			: null
		return {
			state,
			draw,
			move(progress: number) {
				if (follow) {
					follow(progress)
					return
				}
				state.at = progress
				draw()
			},
			jump(progress: number) {
				follow?.(progress, progress)
				state.at = progress
				draw()
			},
		}
	})

	const trigger = ScrollTrigger.create({
		...vars,
		onUpdate: self => players.forEach(player => player.move(self.progress)),
		onRefresh(self) {
			range.start = self.start
			range.end = self.end
			measure?.()
			const progress = gsap.utils.normalize(self.start, self.end, self.scroll())
			players.forEach(player => player.jump(gsap.utils.clamp(0, 1, progress)))
		},
	})

	const box = trigger.trigger?.getBoundingClientRect()
	if (isArriving && box && box.top < window.innerHeight && box.bottom > 0) {
		for (const { state, draw } of players) {
			state.away = 1
			draw()
			gsap.to(state, {
				away: 0,
				duration: SETTLE_SECONDS,
				ease: "power2.inOut",
				onUpdate: draw,
			})
		}
	}
	return trigger
}
