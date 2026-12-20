"use client"

import * as React from "react"

import { useSubscription } from "@/core/hooks/use-subscription"
import { repeatEvery, withTimeout } from "@/core/lib/timing/timing"
import { env } from "@/env"

/**
 * First-party connectivity probe.
 *
 * This used to hit `https://www.gstatic.com/generate_204`, which leaked the
 * user's IP and session duration to a third party every 15 seconds. The CSP
 * then made that actively harmful rather than merely leaky: `connect-src` does
 * not allow gstatic, so the probe throws, the app concludes it is offline, and
 * `networkMode: "online"` pauses **every** mutation indefinitely — todos never
 * send, sign-out hangs on "Logging out…". The failure is timing-dependent
 * because the state starts optimistic and only flips once the first probe
 * fails, which is what made it look like flakiness.
 *
 * `/health` is `@AllowAnonymous`, so the probe works signed-out, and it is on
 * the API origin the page CSP already allows. That policy adds the origin to
 * `connect-src` only when raw `process.env.NEXT_PUBLIC_API_BASE_URL` is a
 * non-empty string — the same check as `apiOrigin` in `next.config.ts`. The
 * zod default on `env.NEXT_PUBLIC_API_BASE_URL` (`http://localhost:3000/api`)
 * is a fallback for other call sites when the variable was never set. It is
 * not a deployment API, and fetching it from a page whose `connect-src` is
 * `'self'` is blocked on every load.
 *
 * When no API origin is configured, subscribers still receive updates, but
 * nothing is fetched. The source follows `navigator.onLine` (and stays
 * optimistic `true` where `navigator` is absent, matching the server render)
 * so a machine that is actually offline still flips.
 */

/**
 * Whether this build was given an API origin.
 *
 * Read the raw `NEXT_PUBLIC_*` variable, not `env.NEXT_PUBLIC_API_BASE_URL`.
 * Next inlines a direct `process.env.NEXT_PUBLIC_*` access at build time, which
 * is the value `headers()` in `next.config.ts` uses for `connect-src`. The
 * validated env substitutes the localhost default when the variable is absent,
 * so it cannot decide whether a probe is allowed.
 */
function isApiOriginConfigured(): boolean {
	// eslint-disable-next-line no-restricted-properties -- must match the CSP's raw env check
	const raw = process.env.NEXT_PUBLIC_API_BASE_URL
	return typeof raw === "string" && raw.trim() !== ""
}

function healthProbeUrl(): string {
	return `${env.NEXT_PUBLIC_API_BASE_URL}/${env.NEXT_PUBLIC_API_VERSION}/health`
}

// --- Shared, module-scoped connectivity source -----------------------------
//
// `navigator.onLine` alone is unreliable when an API origin is configured: it
// only reports whether the machine has *a* network interface, not whether the
// app's own API health endpoint can be reached (localhost dev server,
// LAN/VPN/ethernet with no uplink all read `true`). So when an origin is
// configured we combine it with an active probe to that endpoint, driven by
// the `online`/`offline` events plus a periodic poll. "offline" means the API
// can't be reached, which is when mutations pause.
//
// When no origin is configured there is no health endpoint the page CSP would
// allow. The loop then reports `navigator.onLine` on the `online`/`offline`
// events and does not call `fetch` or poll.
//
// The machinery is module-scoped and shared across all subscribers: a single
// loop runs while at least one subscriber is registered, and every update fans
// out to all of them. This guarantees there is never more than one active
// probe (no doubled background traffic, no inconsistent notifications).

const listeners = new Set<(online: boolean) => void>()

// Last known connectivity state. Starts optimistic (`true`) so SSR/first render
// matches, then reconciles on the first probe — or on `navigator.onLine` when
// no API origin is configured.
let currentOnline = true

// Loop state. `cancelled` gates in-flight probes; `stopPolling`/`handleProbe`
// are the shared poll and event-listener reference, non-null only while running.
// `stopPolling` stays null when the loop is following `navigator.onLine`.
/** A probe that takes longer than this counts as offline. */
export const PROBE_TIMEOUT_MS = 5000
/** How often the loop probes while it has subscribers. */
export const PROBE_INTERVAL_MS = 15_000

let cancelled = false
let stopPolling: (() => void) | null = null
let handleProbe: (() => void) | null = null

function emit(online: boolean) {
	currentOnline = online
	for (const listener of listeners) listener(online)
}

function reportNavigatorOnline() {
	if (cancelled) return
	emit(typeof navigator === "undefined" ? true : navigator.onLine)
}

async function probe() {
	if (typeof navigator !== "undefined" && !navigator.onLine) {
		if (!cancelled) emit(false)
		return
	}

	try {
		// CORS, not `no-cors`: the API already allows this origin, and Chromium
		// cancels an opaque JSON response sent with `nosniff`, so a `no-cors`
		// probe showed as a failed request on every poll. Any response still
		// counts as online. The endpoint is anonymous, so no cookies are sent.
		// A probe that hangs past the timeout is aborted and counts as offline.
		await withTimeout(
			signal =>
				fetch(`${healthProbeUrl()}?t=${Date.now()}`, {
					method: "GET",
					mode: "cors",
					credentials: "omit",
					cache: "no-store",
					signal,
				}),
			PROBE_TIMEOUT_MS
		)
		if (!cancelled) emit(true)
	} catch {
		if (!cancelled) emit(false)
	}
}

function startConnectivityLoop() {
	cancelled = false

	if (!isApiOriginConfigured()) {
		// No `fetch`, no poll. `online`/`offline` are how `navigator.onLine` changes.
		handleProbe = () => reportNavigatorOnline()
		handleProbe()
		window.addEventListener("online", handleProbe)
		window.addEventListener("offline", handleProbe)
		return
	}

	// Stable non-async handler so add/removeEventListener share one reference
	// and no floating promise leaks to the event system.
	handleProbe = () => void probe()

	handleProbe()

	stopPolling = repeatEvery(PROBE_INTERVAL_MS, handleProbe)
	window.addEventListener("online", handleProbe)
	window.addEventListener("offline", handleProbe)
}

function stopConnectivityLoop() {
	cancelled = true

	if (stopPolling !== null) {
		stopPolling()
		stopPolling = null
	}

	if (handleProbe) {
		window.removeEventListener("online", handleProbe)
		window.removeEventListener("offline", handleProbe)
		handleProbe = null
	}
}

/**
 * Subscribes to the shared connectivity source, invoking `callback` with the
 * current online state and on every subsequent change. The subscriber receives
 * the last known state immediately.
 *
 * When an API origin is configured, the single shared probe loop (initial
 * probe, periodic poll, `online`/`offline` listeners) starts when the first
 * subscriber arrives and is torn down when the last one leaves. When no origin
 * is configured, that loop follows `navigator.onLine` and does not fetch.
 * Returns an unsubscribe function.
 *
 * Shared by `useOnlineStatus` and the TanStack Query `onlineManager` bridge so
 * one source drives both.
 */
export function subscribeOnlineStatus(callback: (online: boolean) => void): () => void {
	listeners.add(callback)

	// Hand the new subscriber the last known state right away.
	callback(currentOnline)

	// Start the shared loop only when the first subscriber arrives.
	if (listeners.size === 1) startConnectivityLoop()

	return () => {
		listeners.delete(callback)

		// Tear the shared loop down once nobody is listening.
		if (listeners.size === 0) stopConnectivityLoop()
	}
}

/**
 * Tracks live network connectivity.
 *
 * Thin wrapper over `subscribeOnlineStatus`. Starts optimistic (`true`) so
 * SSR/first render matches, then reconciles on mount before the UI settles.
 */
export function useOnlineStatus() {
	const [isOnline, setIsOnline] = React.useState<boolean>(true)

	useSubscription(() => subscribeOnlineStatus(setIsOnline))

	return isOnline
}
