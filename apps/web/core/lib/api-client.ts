import type { ContractRouterClient } from "@orpc/contract"

import { v1Contract } from "@repo/contracts"

import { ApiError } from "@/core/lib/api-error"
import { getApiUrl } from "@/core/lib/utils"

/**
 * The one way product code reaches the backend: a client typed by the
 * `@repo/contracts` router. A path or payload that does not match the contract
 * is a type error. Raw `fetch(` in features/ and app/ is a lint
 * error that points here.
 *
 * Paths, methods and input shapes come from the contract. Responses are typed
 * by the contract's output schema but not validated at runtime: dates arrive as
 * ISO strings even where the schema says `Date`.
 *
 * Calls go out as plain fetches (`credentials: "include"`, JSON), with the
 * method and path taken from each procedure's contract route. Errors become an
 * `ApiError` carrying the HTTP status and `Retry-After`, which the retry, auth
 * and rate-limit handling classify on. The server-only variant, for server
 * components, is `createServerApiClient()` in `./api-server`.
 */

/** Per-call options: `api.x.y(input, { context: { headers } })`. */
export type ApiCallContext = { headers?: Record<string, string> }

export type ApiClient = ContractRouterClient<typeof v1Contract, ApiCallContext>

export type ApiTransport = {
	/** Base URL including the API version segment, e.g. `.../api/v1`. */
	baseUrl: () => string
	credentials?: RequestCredentials
	cache?: RequestCache
	/** Headers sent on every call (the server variant forwards cookies here). */
	headers?: Record<string, string>
}

type Route = { method?: string; path?: string }

/** Contract paths carry the version (`/v1/...`); the base URL already ends with it. */
const VERSION_PREFIX = /^\/v\d+(?=\/)/

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value)

function routeOf(node: unknown): Route | undefined {
	if (!isRecord(node)) return undefined
	const meta = node["~orpc"]
	if (!isRecord(meta) || !isRecord(meta.route)) return undefined
	const { method, path } = meta.route
	return {
		method: typeof method === "string" ? method : undefined,
		path: typeof path === "string" ? path : undefined,
	}
}

async function errorFor(response: Response): Promise<ApiError> {
	let message = `Request failed (${response.status})`
	try {
		const body: unknown = await response.json()
		if (isRecord(body)) {
			const nested = isRecord(body.error) ? body.error.message : undefined
			const found = typeof body.message === "string" ? body.message : nested
			if (typeof found === "string") message = found
		}
	} catch {
		// A non-JSON error body keeps the status message.
	}
	const header = response.headers.get("retry-after") ?? response.headers.get("x-retry-after")
	const parsed = header ? Number.parseInt(header, 10) : Number.NaN
	return new ApiError(response.status, message, Number.isNaN(parsed) ? undefined : parsed)
}

async function call(
	route: Route,
	input: unknown,
	extraHeaders: Record<string, string> | undefined,
	transport: ApiTransport
): Promise<unknown> {
	const method = route.method ?? "POST"
	const rest: Record<string, unknown> = isRecord(input) ? { ...input } : {}
	const path = (route.path ?? "/")
		.replace(VERSION_PREFIX, "")
		.replace(/\{([^}]+)\}/g, (_, name: string) => {
			const value = rest[name]
			if (value === undefined || value === null) {
				throw new Error(`Missing path parameter "${name}" for ${route.path ?? "/"}`)
			}
			delete rest[name]
			return encodeURIComponent(String(value))
		})

	let url = `${transport.baseUrl()}${path}`
	let body: string | undefined
	if (method === "GET") {
		const query = new URLSearchParams()
		for (const [key, value] of Object.entries(rest)) {
			if (value !== undefined && value !== null) query.set(key, String(value))
		}
		const text = query.toString()
		if (text) url += `?${text}`
	} else if (!isRecord(input) && input !== undefined) {
		body = JSON.stringify(input)
	} else if (Object.keys(rest).length > 0) {
		body = JSON.stringify(rest)
	}

	const response = await fetch(url, {
		method,
		credentials: transport.credentials,
		cache: transport.cache,
		headers: { "Content-Type": "application/json", ...transport.headers, ...extraHeaders },
		body,
	})
	if (!response.ok) throw await errorFor(response)
	if (response.status === 204) return undefined
	return (await response.json()) as unknown
}

function build(node: unknown, transport: ApiTransport): unknown {
	const route = routeOf(node)
	if (route) {
		return (input?: unknown, options?: { context?: ApiCallContext }) =>
			call(route, input, options?.context?.headers, transport)
	}
	const client: Record<string, unknown> = {}
	if (isRecord(node)) {
		for (const [key, child] of Object.entries(node)) {
			if (key !== "~orpc") client[key] = build(child, transport)
		}
	}
	return client
}

/**
 * A client for every procedure in the contract router. Prefer `api` (browser)
 * or `createServerApiClient()` (server components) over calling this directly.
 */
export function createApiClient(transport: ApiTransport): ApiClient {
	return build(v1Contract, transport) as ApiClient
}

/** The browser client: same-site cookies included, URL from NEXT_PUBLIC_API_*. */
export const api: ApiClient = createApiClient({ baseUrl: getApiUrl, credentials: "include" })
