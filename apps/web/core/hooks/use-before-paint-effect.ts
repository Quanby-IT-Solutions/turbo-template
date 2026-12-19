import { useEffect, useLayoutEffect } from "react"

/**
 * Run an effect before the browser paints, not after.
 *
 * `useEffect` runs post-paint, so a crash screen would already be telling the
 * user "our team has been notified" while nothing had been sent yet, and a user
 * who closes the tab on seeing the crash could outrun the report entirely.
 * `useLayoutEffect` runs synchronously after commit and before paint, closing
 * that window. Capturing during render instead is not an option, since it would
 * run again on every re-render and once more during SSR.
 *
 * React has no layout phase on the server and warns when `useLayoutEffect` is
 * used there, so the server falls back to the effect twin, which does nothing
 * either way because there is no paint to beat.
 */
export const useBeforePaintEffect = typeof window === "undefined" ? useEffect : useLayoutEffect
