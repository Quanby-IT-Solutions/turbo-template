import { useGSAP } from "@gsap/react"
import { gsap } from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"

/**
 * The only file that imports GSAP. It weighs about 45 KB gzipped, so load
 * whatever uses it through `next/dynamic`, never in a route's first chunk.
 */
gsap.registerPlugin(useGSAP, ScrollTrigger)

export { gsap, ScrollTrigger, useGSAP }
