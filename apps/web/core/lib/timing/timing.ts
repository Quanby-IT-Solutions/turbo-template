/**
 * The named, tested timers product code uses instead of raw `setTimeout` /
 * `setInterval` (lint rule `timers/no-raw-timer`). Every helper owns its
 * cleanup, and none accepts a zero delay: a zero-delay timer only hides an
 * ordering bug, so fix the order at its source instead.
 *
 * For a timeout tied to a component's lifetime, use `useTimeout` from
 * `@/core/hooks/use-timeout`.
 */

/** The longest delay a browser timer honours; longer ones fire at once. */
export const MAX_TIMER_DELAY_MS = 2_147_483_647

export function assertPositiveDelay(ms: number): void {
	if (!(ms > 0)) {
		throw new RangeError(
			`A ${ms}ms timer only hides an ordering bug. Fix the ordering at its source instead.`
		)
	}
	if (!Number.isFinite(ms) || ms > MAX_TIMER_DELAY_MS) {
		throw new RangeError(
			`A ${ms}ms timer fires at once: browsers clamp delays above ${MAX_TIMER_DELAY_MS}ms.`
		)
	}
}

function abortError(signal: AbortSignal): unknown {
	return signal.reason ?? new DOMException("The operation was aborted.", "AbortError")
}

/**
 * Resolve after `ms`. Rejects with the signal's reason (an `AbortError` by
 * default) and clears its timer as soon as `signal` aborts.
 */
export function delay(ms: number, options: { signal?: AbortSignal } = {}): Promise<void> {
	assertPositiveDelay(ms)
	const { signal } = options
	if (signal?.aborted) return Promise.reject(abortError(signal))

	return new Promise<void>((resolve, reject) => {
		const onAbort = () => {
			clearTimeout(timer)
			reject(abortError(signal as AbortSignal))
		}
		const timer = setTimeout(() => {
			signal?.removeEventListener("abort", onAbort)
			resolve()
		}, ms)
		signal?.addEventListener("abort", onAbort, { once: true })
	})
}

/**
 * Run `work` with a signal that aborts (with a `TimeoutError`) after `ms`.
 * The timer is cleared however `work` settles. Use it to bound a fetch:
 * `withTimeout(signal => fetch(url, { signal }), 5000)`.
 */
export async function withTimeout<T>(
	work: (signal: AbortSignal) => Promise<T>,
	ms: number
): Promise<T> {
	assertPositiveDelay(ms)
	const controller = new AbortController()
	const timer = setTimeout(
		() => controller.abort(new DOMException(`Timed out after ${ms}ms`, "TimeoutError")),
		ms
	)
	try {
		return await work(controller.signal)
	} finally {
		clearTimeout(timer)
	}
}

/** Call `tick` every `ms` until the returned stop function is called. */
export function repeatEvery(ms: number, tick: () => void): () => void {
	assertPositiveDelay(ms)
	const interval = setInterval(tick, ms)
	return () => clearInterval(interval)
}
