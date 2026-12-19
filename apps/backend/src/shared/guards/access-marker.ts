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
	| { ok: false; reason: "missing" | "conflicting" | "invalid" }

/** A route handler or a controller class, as `Reflector.get` accepts it. */
type MetadataTarget = Parameters<Reflector["get"]>[1]

function markersOn(reflector: Reflector, target: MetadataTarget): AccessMarker[] | "invalid" {
	const found: AccessMarker[] = []
	const permissions = reflector.get<unknown>(REQUIRED_PERMISSIONS_KEY, target)
	if (permissions !== undefined) {
		// `@RequirePermissions` on this level is its marker, usable or not. Every
		// key must be a non-empty string: dropping a bad one, or falling through
		// to the controller's marker, would protect less than the author wrote.
		const keys = Array.isArray(permissions) ? (permissions as unknown[]) : []
		const valid = keys.filter((key): key is string => typeof key === "string" && key !== "")
		if (valid.length === 0 || valid.length !== keys.length) return "invalid"
		found.push({ kind: "permissions", permissions: valid })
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
 * `getAllAndOverride` does in both guards). No marker, two on the same level,
 * or a `@RequirePermissions` without valid keys is not a usable answer; callers
 * deny the request.
 */
export function resolveAccessMarker(
	reflector: Reflector,
	handler: MetadataTarget,
	controller: MetadataTarget
): AccessMarkerResult {
	for (const target of [handler, controller]) {
		const markers = markersOn(reflector, target)
		if (markers === "invalid") return { ok: false, reason: "invalid" }
		if (markers.length === 1 && markers[0]) return { ok: true, marker: markers[0] }
		if (markers.length > 1) return { ok: false, reason: "conflicting" }
	}
	return { ok: false, reason: "missing" }
}
