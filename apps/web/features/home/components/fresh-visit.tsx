"use client"

import { useSyncExternalStore } from "react"

/** Nothing to listen to. Leaving the page ends the visit, so coming back is not a fresh one. */
const untilLeaving = () => () => {
	delete document.documentElement.dataset.freshVisit
}

/** Runs before the page below it is laid out. */
const MARK = `if(!location.hash&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&performance.getEntriesByType("navigation")[0]?.type==="navigate")document.documentElement.dataset.freshVisit=""`

/**
 * On a first visit the sections below the window wait to be laid out, which
 * brings the first paint forward on a slow device (`content-visibility` in
 * landing.css). A reload, the back button and a section link need every height
 * to be right at once, so those load the whole page as usual. `layOutScenes` ends
 * the wait before the scenes measure anything, so without scenes there is none.
 *
 * The script is only in the server's HTML: React does not run scripts that it
 * adds in the browser.
 */
export function FreshVisit() {
	const isServerHtml = useSyncExternalStore(
		untilLeaving,
		() => false,
		() => true
	)
	return isServerHtml ? <script dangerouslySetInnerHTML={{ __html: MARK }} /> : null
}
