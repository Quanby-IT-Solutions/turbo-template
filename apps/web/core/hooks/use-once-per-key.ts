import { useEffect, useEffectEvent, useRef } from "react"

/**
 * Run `run(key)` once for each distinct, non-empty `key`, after commit.
 *
 * For single-use actions triggered by what the page was opened with, such as
 * submitting an email-verification token. The ref guard keeps Strict Mode's
 * replayed effects from running it twice, which would consume a single-use
 * token and make a valid link look expired. `run` is read from the latest
 * render, so passing a new function does not re-run it for the same key.
 */
export function useOncePerKey<K extends string>(
	key: K | null | undefined,
	run: (key: K) => void
): void {
	const ranForKey = useRef<K | null>(null)
	const onKey = useEffectEvent(run)

	useEffect(() => {
		if (key && ranForKey.current !== key) {
			ranForKey.current = key
			onKey(key)
		}
	}, [key])
}
