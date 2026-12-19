import { useEffect, useRef } from "react"

/**
 * Subscribe to something outside React for as long as the component is mounted:
 * a browser event, a service worker, a shared connectivity loop.
 *
 * `subscribe` runs once after mount and may return a cleanup, which runs on
 * unmount. It is read once, so a new function on re-render does not
 * resubscribe. Push values into state from inside it (`setState` is stable).
 *
 * Feature code may not call `useEffect` directly (lint rule
 * `effects/no-effect-outside-core`); this is the named hook for real
 * subscriptions.
 */
export function useSubscription(subscribe: () => void | (() => void)): void {
	const subscribeRef = useRef(subscribe)

	useEffect(() => subscribeRef.current(), [])
}
