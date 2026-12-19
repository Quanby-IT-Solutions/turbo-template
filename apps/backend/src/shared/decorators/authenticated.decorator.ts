import { SetMetadata } from "@nestjs/common"

/** Metadata key for {@link Authenticated}. Read by `RbacGuard` through `resolveAccessMarker`. */
export const AUTHENTICATED_KEY = "access:authenticated"

/**
 * Any signed-in user may call this route; no specific permission is needed.
 *
 * One of the four access markers every route handler carries (see
 * `resolveAccessMarker`). `SessionAuthGuard` still rejects a request without a
 * session with 401. Use `@RequirePermissions("resource:action")` when only
 * some users may call the route.
 */
export const Authenticated = () => SetMetadata(AUTHENTICATED_KEY, true)
