import { z } from "zod"

export interface ContractRequest {
	path: string
	query?: Record<string, string>
	body?: Record<string, unknown>
	malformedJson?: string
}

export function buildContractRequests({
	method,
	path,
	inputSchema,
}: {
	method: string
	path: string
	inputSchema?: unknown
}): { valid: ContractRequest; invalid?: ContractRequest } {
	if (inputSchema === undefined) return { valid: { path } }
	if (!(inputSchema instanceof z.ZodObject)) throw new Error(`Expected a Zod object for ${path}`)

	const shape: Record<string, z.ZodType> = inputSchema.shape
	const params = [...path.matchAll(/\{([^}]+)\}/g)].map(match => match[1]!)
	for (const key of params) {
		if (!Object.hasOwn(shape, key))
			throw new Error(`Missing path parameter ${key} in schema for ${path}`)
	}
	const fields = Object.keys(shape).filter(key => !params.includes(key))
	const input: Record<string, unknown> = {}
	for (const [key, schema] of Object.entries(shape)) {
		const wireString = params.includes(key) || method === "GET"
		const candidates = wireString
			? ["1", "fixture", "fixture@example.com"]
			: ["fixture", 1, false, [], "fixture@example.com"]
		const value = candidates.find(candidate => schema.safeParse(candidate).success)
		if (value !== undefined) input[key] = value
		else if (params.includes(key) || !schema.safeParse(undefined).success)
			throw new Error(`No valid fixture for ${path} field ${key}`)
	}
	inputSchema.parse(input)

	function request(values: Record<string, unknown>): ContractRequest {
		const result: ContractRequest = {
			path: path.replace(/\{([^}]+)\}/g, (_, key: string) =>
				encodeURIComponent(String(values[key]))
			),
		}
		const entries = fields.filter(key => key in values).map(key => [key, values[key]] as const)
		if (entries.length) {
			if (method === "GET")
				result.query = Object.fromEntries(entries.map(([key, value]) => [key, String(value)]))
			else result.body = Object.fromEntries(entries)
		}
		return result
	}

	const valid = request(input)
	for (const key of [...fields, ...params]) {
		const candidates = params.includes(key)
			? ["invalid", "0"]
			: method === "GET"
				? ["invalid", ""]
				: [{}, null]
		for (const value of candidates) {
			const malformed = { ...input, [key]: value }
			if (!inputSchema.safeParse(malformed).success) return { valid, invalid: request(malformed) }
		}
	}

	// Compact oRPC always takes path values over body fields. A required
	// nonempty string cannot be omitted without losing the route (404).
	// Verify omission against Zod and exercise the JSON parser over HTTP.
	if (method !== "GET" && !fields.length && params.length && !inputSchema.safeParse({}).success) {
		return { valid, invalid: { path: valid.path, malformedJson: "{" } }
	}
	throw new Error(`No invalid fixture for ${path}`)
}
