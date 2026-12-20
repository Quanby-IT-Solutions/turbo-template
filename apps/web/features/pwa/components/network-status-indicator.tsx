"use client"

import { Wifi01Icon, WifiDisconnected01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useIsMutating, useMutationState } from "@tanstack/react-query"

import { useReconnectPhase } from "@/core/hooks/use-reconnect-phase"
import { useOnlineStatus } from "@/features/pwa/lib/use-online-status"

/**
 * Global connectivity indicator.
 *
 * Fixed badge in the top-right corner, mounted once in the root layout so it is
 * visible on every route.
 *
 * - Offline: persistent red badge until the connection returns.
 * - Offline with queued writes: red badge showing how many todo changes wait.
 * - Reconnecting: green "Syncing N changes" badge while the queued writes replay.
 * - Reconnected: green "Back online" badge shown briefly, then auto-hides.
 * - Steady online: renders nothing. Normal online actions do NOT show a badge —
 *   syncing only appears for offline-queued writes replaying after a reconnect.
 */
export function NetworkStatusIndicator() {
	const isOnline = useOnlineStatus()

	// Paused todo mutations waiting for connectivity (offline-queued writes).
	const pausedFlags = useMutationState({
		filters: { mutationKey: ["todos"], status: "pending" },
		select: mutation => mutation.state.isPaused,
	})
	const queuedCount = pausedFlags.filter(Boolean).length

	// Todo mutations actively executing right now.
	const syncingCount = useIsMutating({ mutationKey: ["todos"] })

	const phase = useReconnectPhase({ isOnline, queuedCount, syncingCount })

	// Steady online with nothing to report → render nothing.
	if (isOnline && phase === "idle") {
		return null
	}

	let label: string
	if (!isOnline) {
		label =
			queuedCount > 0
				? `Offline · ${queuedCount} queued change${queuedCount === 1 ? "" : "s"}`
				: "Offline"
	} else if (phase === "syncing") {
		label = `Syncing ${syncingCount} change${syncingCount === 1 ? "" : "s"}`
	} else {
		label = "Back online"
	}

	return (
		<div
			role="status"
			aria-live="polite"
			className={`fixed top-4 right-4 z-50 flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium text-white shadow-lg transition-colors ${
				isOnline ? "bg-emerald-600" : "bg-destructive"
			}`}
		>
			<HugeiconsIcon
				icon={isOnline ? Wifi01Icon : WifiDisconnected01Icon}
				strokeWidth={2}
				className="size-4"
			/>
			<span>{label}</span>
		</div>
	)
}
