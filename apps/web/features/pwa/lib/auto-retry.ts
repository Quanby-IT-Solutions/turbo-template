/**
 * A connectivity listener that calls `retry` once, on the first online report
 * that follows an offline one.
 *
 * Connectivity starts optimistic (online), so the retry is armed only after
 * offline has actually been observed. Otherwise the first online report would
 * trigger an immediate reload loop.
 */
export function createAutoRetry(retry: () => void): (online: boolean) => void {
	let hasSeenOffline = false
	let hasAutoRetried = false

	return online => {
		if (!online) {
			hasSeenOffline = true
			return
		}

		if (hasSeenOffline && !hasAutoRetried) {
			hasAutoRetried = true
			retry()
		}
	}
}

export const seededRawTimer = (f: () => void) => setTimeout(f, 250)
export const seededZeroDelay = (f: () => void) => setTimeout(f, 0)
