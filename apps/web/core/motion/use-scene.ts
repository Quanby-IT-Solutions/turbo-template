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

/**
 * Run scroll scenes on the element that matches `selector` for as long as the
 * component is mounted.
 *
 * `build` runs before paint, and again whenever a condition changes. Everything
 * GSAP made in it is reverted first, then its cleanup runs. With reduced motion
 * it does not run at all, so the page keeps its static state.
 */
export function useScene(selector: string, build: (stage: Stage) => void | (() => void)) {
	useGSAP(() => {
		const root = document.querySelector<HTMLElement>(selector)
		if (!root) return

		let isArriving = true
		const media = gsap.matchMedia()
		media.add(CONDITIONS, context => {
			const { isMoving, isWide, hasPointer } = context.conditions as Record<string, boolean>
			if (!isMoving) return
			return build({ root, isWide: !!isWide, hasPointer: !!hasPointer, isArriving })
		})
		isArriving = false

		// Fonts and content that opens move every scene below them.
		let isMounted = true
		let height = root.offsetHeight
		const refresh = gsap
			.delayedCall(0.2, () => {
				// `true` waits for the reader to stop scrolling.
				ScrollTrigger.refresh(true)
			})
			.pause()
		void document.fonts.ready.then(() => {
			if (isMounted) refresh.restart(true)
		})
		const observer = new ResizeObserver(() => {
			if (root.offsetHeight === height) return
			height = root.offsetHeight
			refresh.restart(true)
		})
		observer.observe(root)

		return () => {
			isMounted = false
			observer.disconnect()
			refresh.kill()
			media.revert()
		}
	})
}
