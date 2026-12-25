import type { INestApplication } from "@nestjs/common"
import { afterAll, beforeAll, describe, expect, it, jest } from "@jest/globals"
import { eq, inArray } from "drizzle-orm"
import request from "supertest"
import type { App } from "supertest/types"

import { tickets, todos, users } from "@repo/db/schema"

import { createApplication } from "@/bootstrap"
import { FeatureFlagsService } from "@/common/analytics/feature-flags.service"
import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import { createContractHandlerProbe } from "./contract-handler-probe"
import { buildContractRequests, type ContractRequest } from "./contract-requests"
import {
	discoverContractRoutes,
	listContractProcedures,
	type ContractRoute,
} from "./contract-route-discovery"
import { resolveE2eAdminEmail, resolveE2eAdminPassword } from "./e2e-admin-password"

type Actor = "anonymous" | "user" | "admin"

const procedures = listContractProcedures()

describe("generated contract access and input validation", () => {
	let app: INestApplication<App> | undefined
	let server: App
	let restoreProbe: (() => void) | undefined
	const createdTodos: number[] = []
	const submittedTickets: number[] = []
	const routes = new Map<string, ContractRoute>()
	const cookies: Partial<Record<Actor, string>> = {}
	const emails = {
		user: process.env.E2E_TEST_EMAIL?.trim() || "test@gmail.com",
		admin: resolveE2eAdminEmail(),
	}
	const probe = createContractHandlerProbe()
	const defaultLimit = env.THROTTLE_LIMIT
	const strictLimit = env.THROTTLE_STRICT_LIMIT

	async function signIn(email: string, password: string): Promise<string> {
		const response = await request(server)
			.post("/api/v1/auth/sign-in/email")
			.send({ email, password })
		expect(response.status).toBe(200)
		const setCookie: unknown = response.headers["set-cookie"]
		if (!Array.isArray(setCookie))
			throw new Error("Seeded identity did not receive a session cookie")
		const cookie = (setCookie as unknown[])
			.flatMap(header => (typeof header === "string" ? [header.split(";", 1)[0] ?? ""] : []))
			.join("; ")
		if (!cookie.includes("better-auth.session_token="))
			throw new Error("Seeded identity did not receive a session cookie")
		return cookie
	}

	beforeAll(async () => {
		const userPassword = process.env.E2E_TEST_PASSWORD?.trim()
		if (!userPassword)
			throw new Error(
				"Set E2E_TEST_PASSWORD and run pnpm db:seed:e2e for backend contract e2e tests."
			)
		for (const key of ["THROTTLE_LIMIT", "THROTTLE_STRICT_LIMIT"] as const) {
			Reflect.set(env, key, Math.max(env[key], procedures.length * 4))
		}
		app = (await createApplication({ apiDocsEnabled: false })) as INestApplication<App>
		const discovered = discoverContractRoutes(app)
		restoreProbe = probe.attach(discovered.map(item => item.handler))
		for (const route of discovered) routes.set(route.id, route)
		jest.spyOn(app.get(FeatureFlagsService), "isEnabled").mockResolvedValue(true)
		await app.init()
		server = app.getHttpServer()
		cookies.user = await signIn(emails.user, userPassword)
		cookies.admin = await signIn(emails.admin, resolveE2eAdminPassword())
	})

	afterAll(async () => {
		try {
			if (submittedTickets.length)
				await db.delete(tickets).where(inArray(tickets.id, submittedTickets))
			if (createdTodos.length) await db.delete(todos).where(inArray(todos.id, createdTodos))
		} finally {
			Reflect.set(env, "THROTTLE_LIMIT", defaultLimit)
			Reflect.set(env, "THROTTLE_STRICT_LIMIT", strictLimit)
			jest.restoreAllMocks()
			restoreProbe?.()
			await app?.close()
		}
	})

	async function send(
		route: ContractRoute,
		fixture: ContractRequest,
		actor: Actor,
		allowHandler: boolean
	) {
		probe.begin(allowHandler)
		const agent = request(server)
		const method = route.method.toLowerCase() as Lowercase<ContractRoute["method"]>
		const response = agent[method](fixture.path)
		const cookie = cookies[actor]
		if (cookie) response.set("Cookie", cookie)
		if (fixture.query) response.query(fixture.query)
		if (fixture.malformedJson !== undefined)
			response.set("Content-Type", "application/json").send(fixture.malformedJson)
		else if (fixture.body) response.send(fixture.body)
		return response
	}

	/** Todos are personal, so a request that names one needs one the actor owns. */
	async function withOwnTodo(route: ContractRoute, fixture: ContractRequest, actor: Actor) {
		if (actor === "anonymous" || !/^example\.todo\.(get|update|delete)$/.test(route.id))
			return fixture
		const [owner] = await db
			.select({ id: users.id })
			.from(users)
			.where(eq(users.email, emails[actor]))
		if (!owner) throw new Error(`No ${actor} account for contract e2e tests`)
		const [todo] = await db
			.insert(todos)
			.values({ title: "Contract access fixture", authorId: owner.id })
			.returning({ id: todos.id })
		if (!todo) throw new Error("Could not create a todo for contract e2e tests")
		createdTodos.push(todo.id)
		return { ...fixture, path: route.path.replace("{id}", String(todo.id)) }
	}

	async function status(
		route: ContractRoute,
		fixture: ContractRequest,
		actor: Actor,
		expected: 200 | 400 | 401 | 403
	) {
		const sent = expected === 200 ? await withOwnTodo(route, fixture, actor) : fixture
		const response = await send(route, sent, actor, expected === 200)
		const body: unknown = response.body
		if (
			expected === 200 &&
			body &&
			typeof body === "object" &&
			"id" in body &&
			typeof body.id === "number"
		) {
			if (route.id === "ticket.submit") submittedTickets.push(body.id)
			if (route.id === "example.todo.create") createdTodos.push(body.id)
		}
		if (expected === 200) {
			expect(response.status).toBeGreaterThanOrEqual(200)
			expect(response.status).toBeLessThan(300)
		} else {
			expect(response.status).toBe(expected)
		}
		expect(probe.entries()).toBe(expected === 200 ? 1 : 0)
	}

	it.each(procedures)(
		"$id enforces its declared access and validates its input",
		async ({ id }) => {
			const route = routes.get(id)
			if (!route) throw new Error(`No HTTP handler for contract procedure ${id}`)
			const { valid, invalid } = buildContractRequests(route)
			const { kind } = route.access
			const isPublic = kind === "anonymous" || kind === "optional"
			await status(route, valid, "anonymous", isPublic ? 200 : 401)
			if (kind !== "anonymous")
				await status(route, valid, "user", kind === "permissions" ? 403 : 200)
			if (kind === "authenticated") await status(route, valid, "admin", 200)
			if (route.inputSchema && !invalid) throw new Error(`No invalid HTTP request for ${id}`)
			if (invalid)
				await status(
					route,
					invalid,
					kind === "permissions" ? "admin" : isPublic ? "anonymous" : "user",
					400
				)
		}
	)
})
