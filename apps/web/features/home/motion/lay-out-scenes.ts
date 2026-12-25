import type { Scene } from "@/core/motion/use-scene"

/** Selectors of the parts that wait on a fresh visit, in page order. */
const PARTS = "main > section:not(.relay-hero), .relay-closing"
const COUNT = 9

/**
 * Not something that moves: these come before the real scenes and lay out one
 * waiting section each, so a slow device never does the whole page in one go.
 */
export const layOutScenes: readonly Scene[] = Array.from({ length: COUNT }, (_, index) => stage => {
	const part = stage.root.querySelectorAll<HTMLElement>(PARTS)[index]
	if (!part) return
	part.dataset.laidOut = ""
	return () => {
		delete part.dataset.laidOut
	}
})
