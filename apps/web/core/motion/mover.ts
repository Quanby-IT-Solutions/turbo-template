import { gsap } from "./gsap"

/** In full, because GSAP keeps whatever it finds, even a CSS entrance caught halfway. */
const UPRIGHT = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0 }

type Pose = Partial<
	Record<"x" | "y" | "rotation" | "scaleX" | "scaleY" | "skewX" | "opacity", number>
>

/**
 * A setter to call on every frame. Make it while the scene is being built: that
 * is when GSAP notes the element's own styles, to put them back afterwards.
 */
export function mover(element: Element, start: Pose = {}): (pose: Pose) => void {
	gsap.set(element, { ...UPRIGHT, ...start })
	return gsap.quickSetter(element, "css") as (pose: Pose) => void
}
