/**
 * The worker to offer as an update, if there is one.
 *
 * On a first visit the new worker waits for a moment too, with no active one
 * before it. That is an install, not an update.
 */
export function pendingUpdate(
	registration: Pick<ServiceWorkerRegistration, "waiting" | "active">
): ServiceWorker | null {
	return registration.active ? registration.waiting : null
}
