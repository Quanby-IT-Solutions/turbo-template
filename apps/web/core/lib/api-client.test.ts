import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/core/lib/api-error"

import { createApiClient } from "./api-client"

const fetchMock = vi.fn()

/** A minimal Response stand-in, the shape the client reads. */
function respond(status: number, body?: unknown, headers: Record<string, string> = {}) {
	const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
	return {
		ok: status >= 200 && status < 300,
		status,
		headers: { get: (name: string) => lower[name.toLowerCase()] ?? null },
		json: async () => {
			if (body === undefined) throw new SyntaxError("no body")
			return body
		},
	}
}

function lastCall() {
	const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit]
	return { url, init, headers: init.headers as Record<string, string> }
}

const api = createApiClient({ baseUrl: () => "https://api.test/api/v1", credentials: "include" })

beforeEach(() => {
	fetchMock.mockReset()
	fetchMock.mockResolvedValue(respond(200, []))
	vi.stubGlobal("fetch", fetchMock)
})

afterEach(() => {
	vi.unstubAllGlobals()
})

describe("createApiClient", () => {
	it("calls the contract's method and path, under the versioned base URL", async () => {
		await api.example.todo.list()
		const { url, init } = lastCall()
		expect(url).toBe("https://api.test/api/v1/example/todos")
		expect(init.method).toBe("GET")
	})

	it("keeps credentials and the JSON content type, as apiFetch did", async () => {
		await api.rbac.roles.list()
		const { init, headers } = lastCall()
		expect(init.credentials).toBe("include")
		expect(headers["Content-Type"]).toBe("application/json")
	})

	it("fills path parameters from the input and sends the rest as the body", async () => {
		fetchMock.mockResolvedValue(respond(200, { id: 7 }))
		await api.example.todo.update({ id: 7, title: "t", completed: true })
		const { url, init } = lastCall()
		expect(url).toBe("https://api.test/api/v1/example/todos/7")
		expect(init.method).toBe("PUT")
		expect(JSON.parse(String(init.body))).toEqual({ title: "t", completed: true })
	})

	it("encodes path parameters", async () => {
		fetchMock.mockResolvedValue(respond(204))
		await api.rbac.users.removeRole({ userId: "u 1", roleName: "Admin/Ops" })
		const { url, init } = lastCall()
		expect(url).toBe("https://api.test/api/v1/rbac/users/u%201/roles/Admin%2FOps")
		expect(init.method).toBe("DELETE")
		expect(init.body).toBeUndefined()
	})

	it("throws instead of sending a request when a path parameter is missing", async () => {
		const call = api.rbac.roles.delete({} as unknown as { id: number })
		await expect(call).rejects.toThrow('Missing path parameter "id"')
		expect(fetchMock).not.toHaveBeenCalled()
	})

	it("sends the remaining input of a GET as the query string", async () => {
		fetchMock.mockResolvedValue(respond(200, { entries: [], nextCursor: null }))
		await api.rbac.audit.list({ limit: 25 })
		expect(lastCall().url).toBe("https://api.test/api/v1/rbac/audit-log?limit=25")
	})

	it("sends no body when every input field is a path parameter", async () => {
		fetchMock.mockResolvedValue(respond(200, { success: true, id: 3 }))
		await api.example.todo.delete({ id: 3 })
		expect(lastCall().init.body).toBeUndefined()
	})

	it("adds per-call headers from the client context", async () => {
		fetchMock.mockResolvedValue(respond(201, { id: 1 }))
		await api.example.todo.create(
			{ title: "a", completed: false },
			{ context: { headers: { "Idempotency-Key": "key-1" } } }
		)
		const { init, headers } = lastCall()
		expect(init.method).toBe("POST")
		expect(headers["Idempotency-Key"]).toBe("key-1")
		expect(JSON.parse(String(init.body))).toEqual({ title: "a", completed: false })
	})

	it("returns the parsed body, and undefined for 204", async () => {
		fetchMock.mockResolvedValue(respond(200, [{ id: 1 }]))
		await expect(api.example.todo.list()).resolves.toEqual([{ id: 1 }])
		fetchMock.mockResolvedValue(respond(204))
		await expect(api.rbac.users.removeRole({ userId: "u", roleName: "r" })).resolves.toBeUndefined()
	})

	it("throws ApiError with the status, the backend's message and Retry-After", async () => {
		fetchMock.mockResolvedValue(
			respond(429, { success: false, error: { message: "Slow down" } }, { "Retry-After": "12" })
		)
		const error: unknown = await api.example.todo.list().catch((e: unknown) => e)
		expect(error).toBeInstanceOf(ApiError)
		expect(error).toMatchObject({ status: 429, message: "Slow down", retryAfter: 12 })
	})

	it("reads x-retry-after too, and falls back to a status message for a non-JSON body", async () => {
		fetchMock.mockResolvedValue(respond(503, undefined, { "x-retry-after": "3" }))
		const error: unknown = await api.health.check().catch((e: unknown) => e)
		expect(error).toMatchObject({ status: 503, message: "Request failed (503)", retryAfter: 3 })
	})

	it("uses the message field of a flat error body", async () => {
		fetchMock.mockResolvedValue(respond(400, { message: "Bad input" }))
		const error: unknown = await api.health.check().catch((e: unknown) => e)
		expect(error).toMatchObject({ status: 400, message: "Bad input" })
		expect(error).toHaveProperty("retryAfter", undefined)
	})

	it("adds transport headers and cache mode (the server variant's cookie forwarding)", async () => {
		const server = createApiClient({
			baseUrl: () => "http://backend:3000/api/v1",
			cache: "no-store",
			headers: { "cookie": "session=abc", "x-forwarded-for": "203.0.113.8" },
		})
		fetchMock.mockResolvedValue(respond(200, { roles: [], permissions: [] }))
		await server.me.permissions()
		const { url, init, headers } = lastCall()
		expect(url).toBe("http://backend:3000/api/v1/me/permissions")
		expect(init.cache).toBe("no-store")
		expect(init.credentials).toBeUndefined()
		expect(headers).toEqual({
			"Content-Type": "application/json",
			"cookie": "session=abc",
			"x-forwarded-for": "203.0.113.8",
		})
	})
})
