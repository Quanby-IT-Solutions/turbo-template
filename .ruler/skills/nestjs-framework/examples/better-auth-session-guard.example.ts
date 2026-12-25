/**
 * EXAMPLE: Authentication & authorization in this repo.
 *
 * There is NO JWT, NO Passport, NO AuthGuard('jwt'). Auth is Better Auth cookie
 * sessions. This file shows the three real mechanisms:
 *   1. @AllowAnonymous() / @Session() in a controller
 *   2. A custom guard that reads the shared session lookup
 *   3. @RequirePermissions() enforced by the global RbacGuard
 *
 * Real sources: apps/backend/src/shared/guards/rbac.guard.ts,
 * apps/backend/src/modules/v1/examples/todos/todos.controller.ts
 */
import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common"
import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"
import { RequirePermissions } from "@/shared/decorators/require-permissions.decorator"
import {
  resolveRequestSession,
  type RequestWithSession,
} from "@/shared/guards/resolve-request-session"

// ── 1. Controller: public vs authenticated ─────────────────────────────────
@Controller()
export class ProfileController {
  // Public: no session required. Without an access marker the route answers 403.
  @AllowAnonymous()
  @Implement(v1.health.check)
  async publicRoute() {
    return implement(v1.health.check).handler(async () => ({ ok: true }))
  }

  // Authenticated: @Session() yields the verified user. authorId ALWAYS comes
  // from the session, never from client input.
  @RequirePermissions("me:read")
  @Implement(v1.me.get)
  async me(@Session() session: UserSession) {
    return implement(v1.me.get).handler(async () => ({ id: session.user.id }))
  }
}

// ── 2. A custom guard ───────────────────────────────────────────────────────
// resolveRequestSession verifies the session once per request and shares the answer
// between guards. Never read request.session first (an early guard would see nothing)
// and never call getSession yourself (that is a second lookup).
@Injectable()
export class RequireSessionGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithSession>()
    const session = await resolveRequestSession(request)
    if (!session?.user?.id) throw new UnauthorizedException("Authentication required")
    return true
  }
}

// ── 3. Permission enforcement ───────────────────────────────────────────────
// @RequirePermissions(...names) is read by the GLOBAL RbacGuard (APP_GUARD in
// app.module.ts) with AND semantics — the caller must hold every listed
// permission. RbacService fails closed on unknown/misspelled names, and the
// Admin role short-circuits to allow. You do NOT add the guard per-controller;
// it is global. Every route carries exactly one access marker
// (@RequirePermissions, @Authenticated, @OptionalAuth or @AllowAnonymous); an
// unmarked route is denied with 403 (enforced: tooling/eslint/access-marker.mjs).
//
//   @RequirePermissions("posts:create")        // single
//   @RequirePermissions("posts:edit", "posts:publish") // must hold BOTH
//
// Sessions are pinned: 7-day absolute lifetime, 1-day sliding renewal, cookie
// cache OFF (a signed-cookie cache would outlive revocation). Cookies are
// httpOnly + sameSite=lax + secure-in-prod. See the better-auth skill.
