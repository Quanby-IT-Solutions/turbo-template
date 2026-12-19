import {
	ForbiddenException,
	Logger,
	UnauthorizedException,
	type ExecutionContext,
} from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import { Test, type TestingModule } from "@nestjs/testing"

import { RbacService } from "@/common/rbac/rbac.service"
import { AUTHENTICATED_KEY } from "@/shared/decorators/authenticated.decorator"
import { REQUIRED_PERMISSIONS_KEY } from "@/shared/decorators/require-permissions.decorator"

import { OPTIONAL_KEY, PUBLIC_KEY } from "./access-marker"
import { RbacGuard } from "./rbac.guard"
import { resolveRequestSession } from "./resolve-request-session"
import { ThrottlerProxyGuard } from "./throttler-proxy.guard"

jest.mock("@/common/rbac/rbac.service", () => ({
	RbacService: jest.fn().mockImplementation(() => ({
		hasAllPermissions: jest.fn(),
		getMissingPermissions: jest.fn(),
	})),
}))

jest.mock("@/config/env.config", () => ({
	env: { NODE_ENV: "development" },
}))

// better-auth/node and @repo/auth are ESM; mock them so Jest doesn't try to
// parse the real modules. The permission guard reads the user id only from
// resolveRequestSession, so these tests supply that user through getSession.
const mockGetSession = jest.fn().mockResolvedValue(null)
jest.mock("better-auth/node", () => ({
	fromNodeHeaders: jest.fn(() => ({})),
}))
jest.mock("@repo/auth", () => ({
	getAuth: jest.fn(() => ({ api: { getSession: mockGetSession } })),
}))

// Real metadata on a real handler and controller, read by the real Reflector,
// so method-over-class precedence is exercised rather than mocked.
let handlerMetadata: Record<string, unknown> = {}
let controllerMetadata: Record<string, unknown> = {}
const withMetadata = <T extends object>(target: T, metadata: Record<string, unknown>): T => {
	for (const [key, value] of Object.entries(metadata)) Reflect.defineMetadata(key, value, target)
	return target
}
const routeTargets = () => ({
	getHandler: () => withMetadata(function listThings() {}, handlerMetadata),
	getClass: () => withMetadata(class ThingsController {}, controllerMetadata),
})
const requirePermissions = (...permissions: string[]) => {
	handlerMetadata = { [REQUIRED_PERMISSIONS_KEY]: permissions }
}

const buildContext = (
	session?: unknown,
	user?: unknown,
	extra?: Record<string, unknown>
): ExecutionContext =>
	({
		...routeTargets(),
		switchToHttp: () => ({
			getRequest: () => ({ session, user, ...extra }),
		}),
	}) as unknown as ExecutionContext

const buildStableContext = (request: object): ExecutionContext =>
	({
		...routeTargets(),
		switchToHttp: () => ({
			getRequest: () => request,
		}),
	}) as unknown as ExecutionContext

describe("RbacGuard", () => {
	let guard: RbacGuard
	let rbacService: { hasAllPermissions: jest.Mock; getMissingPermissions: jest.Mock }
	const env = require("@/config/env.config").env as { NODE_ENV: string }

	beforeEach(async () => {
		env.NODE_ENV = "development"
		mockGetSession.mockReset()
		mockGetSession.mockResolvedValue(null)
		handlerMetadata = {}
		controllerMetadata = {}

		const app: TestingModule = await Test.createTestingModule({
			providers: [RbacGuard, Reflector, RbacService],
		}).compile()

		guard = app.get(RbacGuard)
		rbacService = app.get(RbacService) as unknown as {
			hasAllPermissions: jest.Mock
			getMissingPermissions: jest.Mock
		}
	})

	describe("access markers (fail closed)", () => {
		let warn: jest.SpyInstance

		beforeEach(() => {
			warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		})

		afterEach(() => warn.mockRestore())

		it("denies a route with no access marker with 403 and logs the route", async () => {
			await expect(guard.canActivate(buildContext())).rejects.toBeInstanceOf(ForbiddenException)
			expect(rbacService.hasAllPermissions).not.toHaveBeenCalled()
			expect(mockGetSession).not.toHaveBeenCalled()
			expect(warn).toHaveBeenCalledWith(
				expect.objectContaining({
					event: "rbac.access_marker_missing",
					route: "ThingsController.listThings",
				})
			)
		})

		it("denies @RequirePermissions() with no key, which names no access level", async () => {
			requirePermissions()
			await expect(guard.canActivate(buildContext())).rejects.toBeInstanceOf(ForbiddenException)
			expect(rbacService.hasAllPermissions).not.toHaveBeenCalled()
		})

		it.each([
			["no key", []],
			["an empty key", [""]],
			["a non-string key", [undefined]],
			["a valid key next to an empty one", ["users:read", ""]],
		])(
			"denies @RequirePermissions with %s, even under an anonymous controller",
			async (_case, permissions) => {
				// The handler meant to protect the route. Falling through to the
				// controller's @AllowAnonymous() would make it public instead.
				controllerMetadata = { [PUBLIC_KEY]: true }
				handlerMetadata = { [REQUIRED_PERMISSIONS_KEY]: permissions }
				await expect(guard.canActivate(buildContext())).rejects.toBeInstanceOf(ForbiddenException)
				expect(rbacService.hasAllPermissions).not.toHaveBeenCalled()
				expect(warn).toHaveBeenCalledWith(
					expect.objectContaining({ event: "rbac.access_marker_invalid" })
				)
			}
		)

		it("denies two markers on the same handler instead of picking one", async () => {
			handlerMetadata = { [AUTHENTICATED_KEY]: true, [PUBLIC_KEY]: true }
			await expect(guard.canActivate(buildContext())).rejects.toBeInstanceOf(ForbiddenException)
			expect(warn).toHaveBeenCalledWith(
				expect.objectContaining({ event: "rbac.access_marker_conflict" })
			)
		})

		it.each([
			["@Authenticated()", AUTHENTICATED_KEY],
			["@OptionalAuth()", OPTIONAL_KEY],
			["@AllowAnonymous()", PUBLIC_KEY],
		])("lets %s through without a permission check", async (_name, key) => {
			handlerMetadata = { [key]: true }
			await expect(guard.canActivate(buildContext())).resolves.toBe(true)
			expect(rbacService.hasAllPermissions).not.toHaveBeenCalled()
			expect(mockGetSession).not.toHaveBeenCalled()
		})

		it("uses the controller's marker when the handler has none", async () => {
			controllerMetadata = { [AUTHENTICATED_KEY]: true }
			await expect(guard.canActivate(buildContext())).resolves.toBe(true)
		})

		it("lets the handler's marker override the controller's", async () => {
			controllerMetadata = { [REQUIRED_PERMISSIONS_KEY]: ["users:manage"] }
			handlerMetadata = { [PUBLIC_KEY]: true }
			await expect(guard.canActivate(buildContext())).resolves.toBe(true)
			expect(rbacService.hasAllPermissions).not.toHaveBeenCalled()
		})

		it("checks the handler's permissions over an anonymous controller", async () => {
			controllerMetadata = { [PUBLIC_KEY]: true }
			requirePermissions("users:manage")
			mockGetSession.mockResolvedValue({ user: { id: "u1" } })
			rbacService.hasAllPermissions.mockResolvedValue(false)
			rbacService.getMissingPermissions.mockResolvedValue(["users:manage"])
			await expect(guard.canActivate(buildContext())).rejects.toBeInstanceOf(ForbiddenException)
			expect(rbacService.hasAllPermissions).toHaveBeenCalledWith("u1", ["users:manage"])
		})
	})

	it("throws UnauthorizedException when no session on protected route", async () => {
		requirePermissions("posts:create")

		await expect(guard.canActivate(buildContext(undefined))).rejects.toBeInstanceOf(
			UnauthorizedException
		)
		expect(rbacService.hasAllPermissions).not.toHaveBeenCalled()
	})

	it("throws UnauthorizedException when session is absent and user is absent", async () => {
		requirePermissions("posts:create")

		await expect(guard.canActivate(buildContext(undefined, undefined))).rejects.toBeInstanceOf(
			UnauthorizedException
		)
		expect(rbacService.hasAllPermissions).not.toHaveBeenCalled()
	})

	it("throws ForbiddenException when the verified lookup supplies the user id", async () => {
		requirePermissions("posts:create")
		rbacService.hasAllPermissions.mockResolvedValue(false)
		mockGetSession.mockResolvedValue({ user: { id: "u1" } })

		await expect(
			guard.canActivate(buildContext(undefined, { id: "someone-else" }))
		).rejects.toBeInstanceOf(ForbiddenException)
		expect(rbacService.hasAllPermissions).toHaveBeenCalledWith("u1", ["posts:create"])
	})

	it("allows when the verified lookup supplies a user who has permission", async () => {
		requirePermissions("posts:create")
		rbacService.hasAllPermissions.mockResolvedValue(true)
		mockGetSession.mockResolvedValue({ user: { id: "u1" } })

		await expect(guard.canActivate(buildContext(undefined, { id: "someone-else" }))).resolves.toBe(
			true
		)
		expect(rbacService.hasAllPermissions).toHaveBeenCalledWith("u1", ["posts:create"])
	})

	it("checks permissions for the user getSession returns when pre-set objects say otherwise", async () => {
		requirePermissions("posts:create")
		rbacService.hasAllPermissions.mockResolvedValue(true)
		mockGetSession.mockResolvedValue({ user: { id: "u1" } })
		const request = {
			headers: {},
			session: { user: { id: "session-u" } },
			user: { id: "user-u" },
		}

		await expect(guard.canActivate(buildStableContext(request))).resolves.toBe(true)
		expect(rbacService.hasAllPermissions).toHaveBeenCalledWith("u1", ["posts:create"])
	})

	it("throws ForbiddenException when authenticated but missing permission", async () => {
		requirePermissions("posts:create")
		rbacService.hasAllPermissions.mockResolvedValue(false)
		mockGetSession.mockResolvedValue({ user: { id: "u1" } })

		await expect(guard.canActivate(buildContext())).rejects.toBeInstanceOf(ForbiddenException)
		expect(rbacService.hasAllPermissions).toHaveBeenCalledWith("u1", ["posts:create"])
	})

	it("allows when authenticated and has permission", async () => {
		requirePermissions("posts:create")
		rbacService.hasAllPermissions.mockResolvedValue(true)
		mockGetSession.mockResolvedValue({ user: { id: "u1" } })

		await expect(guard.canActivate(buildContext())).resolves.toBe(true)
		expect(rbacService.hasAllPermissions).toHaveBeenCalledWith("u1", ["posts:create"])
	})

	it("does not look the session up again when resolution was already recorded", async () => {
		requirePermissions("posts:create")
		mockGetSession.mockResolvedValue(null)
		const request = { headers: {} }
		await resolveRequestSession(request)
		expect(mockGetSession).toHaveBeenCalledTimes(1)

		await expect(guard.canActivate(buildStableContext(request))).rejects.toBeInstanceOf(
			UnauthorizedException
		)
		expect(mockGetSession).toHaveBeenCalledTimes(1)
		expect(rbacService.hasAllPermissions).not.toHaveBeenCalled()
	})

	it("resolves the session itself when not yet attached to the request", async () => {
		requirePermissions("posts:create")
		rbacService.hasAllPermissions.mockResolvedValue(true)
		mockGetSession.mockResolvedValue({ user: { id: "resolved-u" } })

		await expect(guard.canActivate(buildContext(undefined, undefined))).resolves.toBe(true)
		expect(mockGetSession).toHaveBeenCalled()
		expect(rbacService.hasAllPermissions).toHaveBeenCalledWith("resolved-u", ["posts:create"])
	})

	it("rejects with the lookup error when a pre-set session is present and getSession throws", async () => {
		requirePermissions("posts:create")
		const lookupError = new Error("database unavailable")
		mockGetSession.mockRejectedValue(lookupError)
		const request = {
			headers: {},
			session: { user: { id: "preset-user" } },
			user: { id: "preset-user" },
		}

		await expect(guard.canActivate(buildStableContext(request))).rejects.toBe(lookupError)
		expect(rbacService.hasAllPermissions).not.toHaveBeenCalled()
	})

	it("returns 401 when getSession returns null for a request that already carries a user id", async () => {
		requirePermissions("posts:create")
		mockGetSession.mockResolvedValue(null)
		const request = {
			headers: {},
			session: { user: { id: "preset-user" } },
			user: { id: "preset-user" },
		}

		await expect(guard.canActivate(buildStableContext(request))).rejects.toBeInstanceOf(
			UnauthorizedException
		)
		expect(mockGetSession).toHaveBeenCalledTimes(1)
		expect(rbacService.hasAllPermissions).not.toHaveBeenCalled()
	})

	it("calls getSession again in the permission guard after the throttler lookup threw", async () => {
		requirePermissions("posts:create")
		rbacService.hasAllPermissions.mockResolvedValue(true)
		mockGetSession.mockRejectedValueOnce(new Error("database unavailable"))
		mockGetSession.mockResolvedValueOnce({ user: { id: "u1" } })
		const request = {
			headers: {},
			ips: ["203.0.113.9"],
			ip: "203.0.113.9",
			session: { user: { id: "preset-user" } },
			user: { id: "preset-user" },
		}
		const throttler = Object.create(ThrottlerProxyGuard.prototype) as ThrottlerProxyGuard

		await expect(throttler["getTracker"](request)).resolves.toBe("203.0.113.9")
		expect(mockGetSession).toHaveBeenCalledTimes(1)

		await expect(guard.canActivate(buildStableContext(request))).resolves.toBe(true)
		expect(mockGetSession).toHaveBeenCalledTimes(2)
		expect(rbacService.hasAllPermissions).toHaveBeenCalledWith("u1", ["posts:create"])
	})

	it("includes missingPermissions in non-production 403 response", async () => {
		env.NODE_ENV = "development"
		requirePermissions("posts:create")
		rbacService.hasAllPermissions.mockResolvedValue(false)
		rbacService.getMissingPermissions.mockResolvedValue(["posts:create"])
		mockGetSession.mockResolvedValue({ user: { id: "u1" } })

		try {
			await guard.canActivate(buildContext())
			fail("expected ForbiddenException")
		} catch (error) {
			expect(error).toBeInstanceOf(ForbiddenException)
			const response = (error as ForbiddenException).getResponse()
			expect(response).toMatchObject({
				message: "Forbidden",
				missingPermissions: ["posts:create"],
			})
		}
	})

	it("reports only unmet permissions when some required permissions are satisfied", async () => {
		env.NODE_ENV = "development"
		requirePermissions("posts:create", "posts:delete", "posts:read")
		rbacService.hasAllPermissions.mockResolvedValue(false)
		rbacService.getMissingPermissions.mockResolvedValue(["posts:delete", "posts:read"])
		mockGetSession.mockResolvedValue({ user: { id: "u1" } })

		try {
			await guard.canActivate(buildContext())
			fail("expected ForbiddenException")
		} catch (error) {
			expect(error).toBeInstanceOf(ForbiddenException)
			const response = (error as ForbiddenException).getResponse()
			expect(response).toMatchObject({
				message: "Forbidden",
				missingPermissions: ["posts:delete", "posts:read"],
			})
			expect((response as Record<string, unknown>).missingPermissions).not.toContain("posts:create")
			expect(rbacService.getMissingPermissions).toHaveBeenCalledWith("u1", [
				"posts:create",
				"posts:delete",
				"posts:read",
			])
		}
	})

	it("returns generic 403 message in production", async () => {
		env.NODE_ENV = "production"
		requirePermissions("posts:create")
		rbacService.hasAllPermissions.mockResolvedValue(false)
		mockGetSession.mockResolvedValue({ user: { id: "u1" } })

		try {
			await guard.canActivate(buildContext())
			fail("expected ForbiddenException")
		} catch (error) {
			expect(error).toBeInstanceOf(ForbiddenException)
			const response = (error as ForbiddenException).getResponse()
			expect(response).toMatchObject({ message: "Forbidden" })
			expect((response as Record<string, unknown>).missingPermissions).toBeUndefined()
		}
	})
})
