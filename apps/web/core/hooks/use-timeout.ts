import { useEffect, useEffectEvent } from "react"

import { assertPositiveDelay } from "@/core/lib/timing/timing"

/**
 * Call `callback` once, `ms` after the delay is set. A `null` delay means no
 * timer. Changing the delay restarts it; unmounting clears it. The latest
 * `callback` is the one that runs, without restarting the timer.
 */
export function useTimeout(callback: () => void, ms: number | null): void {
	if (ms !== null) assertPositiveDelay(ms)
	const onTimeout = useEffectEvent(callback)

	useEffect(() => {
		if (ms === null) return
		const timer = setTimeout(() => onTimeout(), ms)
		return () => clearTimeout(timer)
	}, [ms])
}
