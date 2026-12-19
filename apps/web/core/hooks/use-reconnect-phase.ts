import { useEffect, useState } from "react"

export type ReconnectPhase = "idle" | "syncing" | "reconnected"

export type ReconnectInput = {
	isOnline: boolean
	/** Writes queued while offline, waiting to replay. */
	queuedCount: number
	/** Writes executing right now. */
	syncingCount: number
}

/** How long "Back online" stays up after a reconnect. */
const RECONNECTED_MS = 3000

/**
 * The connectivity badge's state machine.
 *
 * - `idle` while steadily online. Ordinary online writes never leave idle.
 * - On an offline→online edge: `syncing` if queued or replaying writes exist,
 *   otherwise `reconnected` straight away.
 * - `syncing` → `reconnected` once the replay drains to zero.
 * - `reconnected` → `idle` after a brief window.
 * - Losing connectivity resets to `idle`; the badge shows "Offline" then.
 */
export function useReconnectPhase({
	isOnline,
	queuedCount,
	syncingCount,
}: ReconnectInput): ReconnectPhase {
	const [phase, setPhase] = useState<ReconnectPhase>("idle")
	// Set on an offline→online transition; drives the syncing/back-online flow.
	// Without it, a plain online mutation would light up the badge too.
	const [reconnecting, setReconnecting] = useState(false)
	const [prevOnline, setPrevOnline] = useState(isOnline)
	const [prevSyncingCount, setPrevSyncingCount] = useState(syncingCount)

	// State follows the inputs during render (React's "adjust state when a prop
	// changes" pattern), so there is no effect and no extra paint in between.
	// Carried through this render so the drain check below sees an edge handled
	// above (the refs this replaces were updated in place).
	let isReconnecting = reconnecting
	if (isOnline !== prevOnline) {
		setPrevOnline(isOnline)
		if (!isOnline) {
			isReconnecting = false
			setReconnecting(false)
			setPhase("idle")
		} else if (queuedCount > 0 || syncingCount > 0) {
			// Queued/replaying writes → show syncing until it drains.
			isReconnecting = true
			setReconnecting(true)
			setPhase("syncing")
		} else {
			// Nothing to replay → flash "Back online" straight away.
			setPhase("reconnected")
		}
	}

	// Flash "Back online" once the deferred replay finishes (syncing count drops
	// from a positive value back to zero). Guarded by `reconnecting` so fresh
	// online mutations never trigger it.
	if (syncingCount !== prevSyncingCount) {
		setPrevSyncingCount(syncingCount)
		if (isReconnecting && prevSyncingCount > 0 && syncingCount === 0) {
			setReconnecting(false)
			setPhase("reconnected")
		}
	}

	// Auto-hide the reconnected confirmation after a brief window.
	useEffect(() => {
		if (phase !== "reconnected") {
			return
		}

		const timeout = setTimeout(() => setPhase("idle"), RECONNECTED_MS)
		return () => clearTimeout(timeout)
	}, [phase])

	return phase
}
