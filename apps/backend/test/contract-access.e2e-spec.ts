import type { INestApplication } from "@nestjs/common"
import { afterAll, beforeAll, describe, expect, it, jest } from "@jest/globals"
import { asc, inArray } from "drizzle-orm"
import request from "supertest"
import type { App } from "supertest/types"

import { tickets, todos } from "@repo/db/schema"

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
	let seededTodoId: number | undefined
	const submittedTickets: number[] = []
	const routes = new Map<string, ContractRoute>()
	const cookies: Partial<Record<Actor, string>> = {}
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
		cookies.user = await signIn(
			process.env.E2E_TEST_EMAIL?.trim() || "test@gmail.com",
			userPassword
		)
		cookies.admin = await signIn(resolveE2eAdminEmail(), resolveE2eAdminPassword())
		const [seededTodo] = await db
			.select({ id: todos.id })
			.from(todos)
			.orderBy(asc(todos.id))
			.limit(1)
		seededTodoId = seededTodo?.id
	})

	afterAll(async () => {
		try {
			if (submittedTickets.length)
				await db.delete(tickets).where(inArray(tickets.id, submittedTickets))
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

	async function status(
		route: ContractRoute,
		fixture: ContractRequest,
		actor: Actor,
		expected: 200 | 400 | 401 | 403
	) {
		const response = await send(route, fixture, actor, expected === 200)
		const body: unknown = response.body
		if (
			route.id === "ticket.submit" &&
			expected === 200 &&
			body &&
			typeof body === "object" &&
			"id" in body &&
			typeof body.id === "number"
		) {
			submittedTickets.push(body.id)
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
			if (id === "example.todo.get") {
				if (seededTodoId === undefined)
					throw new Error("Run pnpm db:seed to provide a todo for contract e2e tests.")
				valid.path = route.path.replace("{id}", String(seededTodoId))
			}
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
