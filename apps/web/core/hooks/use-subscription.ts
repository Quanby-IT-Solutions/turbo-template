import { useEffect, useEffectEvent } from "react"

/**
 * Subscribe to something outside React for as long as the component is mounted:
 * a browser event, a service worker, a shared connectivity loop.
 *
 * `subscribe` runs once after mount and may return a cleanup, which runs on
 * unmount. A new function on re-render does not resubscribe; the latest one is
 * what runs if the effect replays (Strict Mode, Fast Refresh). Push values into state from inside it (`setState` is stable).
 *
 * Feature code may not call `useEffect` directly (lint rule
 * `effects/no-effect-outside-core`); this is the named hook for real
 * subscriptions.
 */
export function useSubscription(subscribe: () => void | (() => void)): void {
	const run = useEffectEvent(subscribe)

	useEffect(() => run(), [])
}
