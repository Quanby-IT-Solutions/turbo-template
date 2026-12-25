import { type INestApplication } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { afterEach, beforeEach, describe, expect, it } from "@jest/globals"
import request from "supertest"
import { type App } from "supertest/types"

import { getAuth } from "@repo/auth"

import { createApplication } from "../src/bootstrap"
import { resolveE2eAdminEmail, resolveE2eAdminPassword } from "./e2e-admin-password"

describe("Examples API (e2e)", () => {
	let app: INestApplication<App>

	beforeEach(async () => {
		// The real production configuration — auth middleware, CORS, helmet, body
		// parsers, versioning — rather than a hand-rolled approximation of it.
		app = (await createApplication()) as INestApplication<App>
		await app.init()
	})

	afterEach(async () => {
		await app.close()
	})

	// One sign-in for the file: Better Auth allows few per window.
	let adminCookie: string | undefined

	async function signInAsAdmin() {
		if (adminCookie) return adminCookie
		// Password is SEED_ADMIN_PASSWORD from packages/db/.env (loaded in
		// setup-env.ts) — the same value `pnpm db:seed` wrote. E2E_ADMIN_PASSWORD
		// is an explicit override. The seeder randomises the password when that
		// variable is unset; the suite fails at startup instead of guessing.
		const signIn = await request(app.getHttpServer()).post("/api/v1/auth/sign-in/email").send({
			email: resolveE2eAdminEmail(),
			password: resolveE2eAdminPassword(),
		})
		expect(signIn.status).toBe(200)
		adminCookie = ((signIn.headers["set-cookie"] ?? []) as string[]).join("; ")
		return adminCookie
	}

	/** A brand-new account: no role, no permission, no todos. */
	async function signUpAsNewcomer() {
		const { user } = await getAuth().api.signUpEmail({
			body: {
				name: "Newcomer",
				email: `newcomer-${randomUUID()}@test.local`,
				password: "newcomer-password-1",
			},
		})
		const context = await getAuth().$context
		await context.internalAdapter.updateUser(user.id, { emailVerified: true })
		const signIn = await request(app.getHttpServer())
			.post("/api/v1/auth/sign-in/email")
			.send({ email: user.email, password: "newcomer-password-1" })
		expect(signIn.status).toBe(200)
		return {
			cookie: ((signIn.headers["set-cookie"] ?? []) as string[]).join("; "),
			remove: () => context.internalAdapter.deleteUser(user.id),
		}
	}

	it("/api/v1/example/todos (GET) needs a session", async () => {
		await request(app.getHttpServer()).get("/api/v1/example/todos").expect(401)
	})

	it("/api/v1/example/todos (GET)", async () => {
		const response = await request(app.getHttpServer())
			.get("/api/v1/example/todos")
			.set("Cookie", await signInAsAdmin())
			.expect(200)
		expect(Array.isArray(response.body)).toBe(true)
		expect(response.body.length).toBeGreaterThan(0)
		expect(response.body[0]).toEqual(
			expect.objectContaining({
				id: expect.any(Number),
				title: expect.any(String),
				completed: expect.any(Boolean),
			})
		)
	})

	it("/api/v1/example/todos is only served under the v1 prefix", async () => {
		// The old assertion expected an `apiVersion` field the payload has never
		// carried. What actually matters is that the route is version-scoped, so
		// assert that directly: v1 serves it, the unversioned path does not.
		const cookie = await signInAsAdmin()
		const get = (path: string) => request(app.getHttpServer()).get(path).set("Cookie", cookie)
		await get("/api/v1/example/todos").expect(200)
		await get("/api/example/todos").expect(404)
	})

	it("a new account without any role keeps its own private list", async () => {
		const server = app.getHttpServer()
		const admin = await signInAsAdmin()
		const newcomer = await signUpAsNewcomer()
		const list = async (cookie: string) =>
			(await request(server).get("/api/v1/example/todos").set("Cookie", cookie).expect(200))
				.body as Array<{ id: number }>
		try {
			// Starts empty, although other people have todos.
			expect(await list(newcomer.cookie)).toEqual([])
			expect((await list(admin)).length).toBeGreaterThan(0)

			const { id } = (
				await request(server)
					.post("/api/v1/example/todos")
					.set("Cookie", newcomer.cookie)
					.send({ title: "My first todo" })
					.expect(200)
			).body as { id: number }
			expect((await list(newcomer.cookie)).map(todo => todo.id)).toEqual([id])

			// Not even an admin sees it, by list or by id.
			expect((await list(admin)).map(todo => todo.id)).not.toContain(id)
			await request(server).get(`/api/v1/example/todos/${id}`).set("Cookie", admin).expect(404)
			await request(server)
				.delete(`/api/v1/example/todos/${id}`)
				.set("Cookie", newcomer.cookie)
				.expect(200)
		} finally {
			await newcomer.remove()
		}
	})

	it("/api/v1/example/todos (POST/PUT/PATCH/DELETE) full CRUD", async () => {
		const server = app.getHttpServer()

		const cookie = await signInAsAdmin()

		// Create
		const created = await request(server)
			.post("/api/v1/example/todos")
			.set("Cookie", cookie)
			.send({ title: "New todo", completed: false })
			.expect(200)
		expect(created.body).toEqual(expect.objectContaining({ title: "New todo", completed: false }))

		const id = created.body.id

		// Replace
		const replaced = await request(server)
			.put(`/api/v1/example/todos/${id}`)
			.set("Cookie", cookie)
			.send({ title: "Replaced todo", completed: true })
			.expect(200)
		expect(replaced.body).toEqual(
			expect.objectContaining({ id, title: "Replaced todo", completed: true })
		)

		// No PATCH: the contract declares GET, POST, PUT and DELETE only. The suite
		// used to exercise a PATCH route that has never existed — asserted here so
		// the absence is deliberate rather than forgotten.
		await request(server)
			.patch(`/api/v1/example/todos/${id}`)
			.set("Cookie", cookie)
			.send({ completed: false })
			.expect(404)

		// Delete
		await request(server).delete(`/api/v1/example/todos/${id}`).set("Cookie", cookie).expect(200)
	})
})
