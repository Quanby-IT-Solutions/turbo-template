"use client"

import React from "react"
import { SerwistProvider } from "@serwist/turbopack/react"
import { toast } from "sonner"

import { useSubscription } from "@/core/hooks/use-subscription"
import { flushPersistedQueryCache } from "@/services/tanstack-query/cache-persistence"
import { pendingUpdate } from "@/features/pwa/lib/pending-update"
import { createControllerChangeHandler } from "@/features/pwa/lib/sw-reload"
import { env } from "@/env"

/**
 * PWA service-worker registration boundary.
 *
 * - Production: registers the SW served at `/serwist/sw.js`.
 * - Development: renders children directly and self-heals by unregistering any
 *   SW + deleting PWA caches left over from a prior production build on the
 *   same origin (e.g. localhost).
 */
export function SerwistRegistrationProvider({ children }: { children: React.ReactNode }) {
	const isProd = env.NODE_ENV === "production"

	useSubscription(clearDevServiceWorkers)

	if (!isProd) {
		return <>{children}</>
	}

	// No `reloadOnOnline`: that prop force-reloads the current screen on every
	// reconnect, discarding in-memory UI state.
	return (
		<SerwistProvider swUrl="/serwist/sw.js">
			<ServiceWorkerUpdatePrompt />
			{children}
		</SerwistProvider>
	)
}

/**
 * Offers the user a reload when a new service worker is waiting.
 *
 * `app/sw.ts` no longer sets `skipWaiting`, so a newly-installed worker sits in
 * `waiting` instead of swapping the code under an open tab. This is the piece
 * that makes that deliberate rather than merely deferred: it detects the
 * waiting worker, asks, and only then tells it to activate.
 */
function ServiceWorkerUpdatePrompt() {
	useSubscription(watchServiceWorkerUpdates)

	return null
}

/**
 * Development only: unregister any service worker and delete every PWA cache
 * left over from a prior production build on the same origin (e.g. localhost).
 */
function clearDevServiceWorkers(): void {
	if (env.NODE_ENV === "production") {
		return
	}

	if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
		return
	}

	void navigator.serviceWorker.getRegistrations().then(registrations => {
		for (const registration of registrations) {
			void registration.unregister()
		}
	})

	// Dev-only: delete ALL caches for this origin. Serwist's Next.js
	// `defaultCache` uses concrete names (`pages`, `pages-rsc`,
	// `next-static-js-assets`, `next-image`, `static-image-assets`, ...) that a
	// substring allowlist would miss, leaving stale app-shell/runtime entries.
	// Clearing everything guarantees a clean dev state after a prior prod build.
	if (typeof caches !== "undefined") {
		void caches.keys().then(keys => {
			for (const key of keys) {
				void caches.delete(key)
			}
		})
	}
}

/**
 * Watch for a waiting service worker and offer a reload. Returns the cleanup.
 */
function watchServiceWorkerUpdates(): (() => void) | undefined {
	if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return

	let cancelled = false

	// Read before `getRegistration()` awaits. A controller already present
	// means this tab is past the first claim, so the next change is an update.
	const { onControllerChange, markAccepted } = createControllerChangeHandler({
		initiallyControlled: navigator.serviceWorker.controller !== null,
		beforeReload: () => flushPersistedQueryCache(),
		reload: () => {
			if (!cancelled) window.location.reload()
		},
	})

	const offer = (registration: ServiceWorkerRegistration) => {
		const waiting = pendingUpdate(registration)
		if (!waiting || cancelled) return

		toast("A new version is available.", {
			id: "sw-update",
			duration: Infinity,
			action: {
				label: "Reload",
				onClick: () => {
					// The worker activates only now, with the user's consent.
					// An uncontrolled tab still reloads for this acceptance.
					markAccepted()
					waiting.postMessage({ type: "SKIP_WAITING" })
				},
			},
		})
	}

	void navigator.serviceWorker.getRegistration().then(registration => {
		if (!registration || cancelled) return

		offer(registration)
		registration.addEventListener("updatefound", () => {
			const installing = registration.installing
			installing?.addEventListener("statechange", () => {
				if (installing.state === "installed") offer(registration)
			})
		})
	})

	// A first claim sets the controlled flag and leaves the page where it is.
	// An update reloads once the new worker has taken control, after a
	// bounded flush, so every open tab lands on the same version.
	navigator.serviceWorker.addEventListener("controllerchange", onControllerChange)

	return () => {
		cancelled = true
		navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange)
	}
}

/**
 * Unregister every service worker and delete every cache for this origin.
 *
 * The existing self-heal returns early in production, so a bad worker shipped
 * to production could not be recovered from in the browser at all — the user
 * had to know to clear site data manually. This works in every environment and
 * is exported so a support page or console can call it.
 *
 * Deletes ALL caches rather than an allowlist: Serwist's defaultCache uses
 * concrete names (`pages`, `pages-rsc`, `next-static-js-assets`, `next-image`,
 * ...) that a substring match would miss, leaving exactly the stale app-shell
 * entries the recovery exists to clear.
 */
export async function resetServiceWorker(): Promise<void> {
	if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return

	const registrations = await navigator.serviceWorker.getRegistrations()
	await Promise.all(registrations.map(registration => registration.unregister()))

	if (typeof caches !== "undefined") {
		const keys = await caches.keys()
		await Promise.all(keys.map(key => caches.delete(key)))
	}
}
