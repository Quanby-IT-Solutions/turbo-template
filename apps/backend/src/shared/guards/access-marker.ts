import type { Reflector } from "@nestjs/core"

import { AUTHENTICATED_KEY } from "@/shared/decorators/authenticated.decorator"
import { REQUIRED_PERMISSIONS_KEY } from "@/shared/decorators/require-permissions.decorator"

/**
 * Metadata keys set by `@AllowAnonymous()` and `@OptionalAuth()` from
 * `@thallesp/nestjs-better-auth`. `SessionAuthGuard` reads the same strings.
 */
export const PUBLIC_KEY = "PUBLIC"
export const OPTIONAL_KEY = "OPTIONAL"

export const ACCESS_MARKERS =
	'@RequirePermissions("resource:action"), @Authenticated(), @OptionalAuth() or @AllowAnonymous()'

export type AccessMarker =
	| { kind: "permissions"; permissions: string[] }
	| { kind: "authenticated" }
	| { kind: "optional" }
	| { kind: "anonymous" }

export type AccessMarkerResult =
	| { ok: true; marker: AccessMarker }
	| { ok: false; reason: "missing" | "conflicting" }

/** A route handler or a controller class, as `Reflector.get` accepts it. */
type MetadataTarget = Parameters<Reflector["get"]>[1]

function markersOn(reflector: Reflector, target: MetadataTarget): AccessMarker[] {
	const found: AccessMarker[] = []
	const permissions = reflector.get<unknown>(REQUIRED_PERMISSIONS_KEY, target)
	if (Array.isArray(permissions)) {
		// `@RequirePermissions()` with no key grants nothing to check, so it is
		// not a marker: the route stays unmarked and is denied.
		const keys = permissions.filter((key): key is string => typeof key === "string" && key !== "")
		if (keys.length > 0) found.push({ kind: "permissions", permissions: keys })
	}
	if (reflector.get<unknown>(AUTHENTICATED_KEY, target) === true)
		found.push({ kind: "authenticated" })
	if (reflector.get<unknown>(OPTIONAL_KEY, target) === true) found.push({ kind: "optional" })
	if (reflector.get<unknown>(PUBLIC_KEY, target) === true) found.push({ kind: "anonymous" })
	return found
}

/**
 * The one access marker that applies to a route: the handler's own marker, or
 * the controller's when the handler has none (method overrides class, as
 * `getAllAndOverride` does in both guards). No marker, or two on the same
 * level, is not a usable answer; callers deny the request.
 */
export function resolveAccessMarker(
	reflector: Reflector,
	handler: MetadataTarget,
	controller: MetadataTarget
): AccessMarkerResult {
	for (const target of [handler, controller]) {
		const markers = markersOn(reflector, target)
		if (markers.length === 1 && markers[0]) return { ok: true, marker: markers[0] }
		if (markers.length > 1) return { ok: false, reason: "conflicting" }
	}
	return { ok: false, reason: "missing" }
}
