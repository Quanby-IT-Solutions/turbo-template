import { gsap, ScrollTrigger, useGSAP } from "./gsap"

const CONDITIONS = {
	isMoving: "(prefers-reduced-motion: no-preference)",
	isWide: "(min-width: 64rem)",
	isTall: "(min-height: 42rem)",
	hasPointer: "(hover: hover) and (pointer: fine)",
}

export type Stage = {
	root: HTMLElement
	isWide: boolean
	hasPointer: boolean
	/** True when the scenes start on a page the reader can already see, not after a resize. */
	isArriving: boolean
}

export type Scene = (stage: Stage) => void | (() => void)

/**
 * Run scroll scenes on the element that matches `selector` for as long as the
 * component is mounted.
 *
 * On a page that has just loaded, one scene is built per frame, so a slow
 * device can still scroll and answer in between. When a condition changes
 * later, they are all rebuilt before paint. Everything GSAP made in a scene is
 * reverted first, then the scene's own cleanup runs. With reduced motion none
 * is built, so the page keeps its static state.
 */
export function useScenes(selector: string, scenes: readonly Scene[]) {
	useGSAP(() => {
		const root = document.querySelector<HTMLElement>(selector)
		if (!root) return

		// Fonts and content that opens move every scene below them.
		let isMounted = true
		let height = 0
		const refresh = gsap
			.delayedCall(0.2, () => {
				// `true` waits for the reader to stop scrolling.
				ScrollTrigger.refresh(true)
			})
			.pause()
		if (document.fonts.status !== "loaded") {
			void document.fonts.ready.then(() => {
				if (isMounted) refresh.restart(true)
			})
		}
		const observer = new ResizeObserver(() => {
			if (root.offsetHeight === height) return
			height = root.offsetHeight
			refresh.restart(true)
		})
		const watchHeight = () => {
			height = root.offsetHeight
			observer.observe(root)
		}

		let isArriving = true
		const media = gsap.matchMedia()
		media.add(CONDITIONS, context => {
			const { isMoving, isWide, hasPointer } = context.conditions as Record<string, boolean>
			if (!isMoving) return
			const stage: Stage = { root, isWide: !!isWide, hasPointer: !!hasPointer, isArriving }
			const cleanups: ReturnType<Scene>[] = []
			if (!isArriving) {
				for (const build of scenes) cleanups.push(build(stage))
				watchHeight()
				return () => cleanups.forEach(cleanup => cleanup?.())
			}

			let next = 0
			const buildNext = () => {
				const build = scenes[next++]
				if (!build) {
					gsap.ticker.remove(buildNext)
					watchHeight()
					return
				}
				context.add(() => {
					cleanups.push(build(stage))
				})
			}
			gsap.ticker.add(buildNext)
			return () => {
				gsap.ticker.remove(buildNext)
				cleanups.forEach(cleanup => cleanup?.())
			}
		})
		isArriving = false

		return () => {
			isMounted = false
			observer.disconnect()
			refresh.kill()
			media.revert()
		}
	})
}
