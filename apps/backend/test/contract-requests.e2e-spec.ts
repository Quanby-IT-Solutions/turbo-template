import { z } from "zod"

import { buildContractRequests } from "./contract-requests"

describe("contract HTTP fixtures", () => {
	it("leaves input-free procedures alone", () => {
		expect(buildContractRequests({ method: "GET", path: "/api/v1/examples" })).toEqual({
			valid: { path: "/api/v1/examples" },
		})
	})

	it("fails when the path names a parameter outside the schema", () => {
		expect(() =>
			buildContractRequests({
				method: "GET",
				path: "/examples/{key}",
				inputSchema: z.object({ count: z.coerce.number() }),
			})
		).toThrow("key")
	})

	it("splits path and body and invalidates a body field", () => {
		const inputSchema = z.object({
			key: z.coerce.number().int().positive(),
			address: z.string().email(),
			items: z.array(z.string()),
		})
		const { valid, invalid } = buildContractRequests({
			method: "PATCH",
			path: "/api/v1/examples/{key}",
			inputSchema,
		})
		expect(valid.path).toBe("/api/v1/examples/1")
		expect(valid.body).not.toHaveProperty("key")
		expect(inputSchema.safeParse({ key: "1", ...valid.body }).success).toBe(true)
		expect(invalid?.path).toBe(valid.path)
		expect(invalid?.body).toHaveProperty("address")
		expect(inputSchema.safeParse({ key: "1", ...invalid?.body }).success).toBe(false)
	})

	it("invalidates an optional query with a wire string", () => {
		const inputSchema = z.object({ count: z.coerce.number().positive().optional() })
		const { valid, invalid } = buildContractRequests({
			method: "GET",
			path: "/examples",
			inputSchema,
		})
		expect(inputSchema.safeParse(valid.query ?? {}).success).toBe(true)
		expect(typeof invalid?.query?.count).toBe("string")
		expect(inputSchema.safeParse(invalid?.query).success).toBe(false)
	})

	it("invalidates numeric path parameters with a nonempty segment", () => {
		const { invalid } = buildContractRequests({
			method: "DELETE",
			path: "/examples/{key}",
			inputSchema: z.object({ key: z.coerce.number().positive() }),
		})
		expect(invalid?.path).toMatch(/^\/examples\/\D+$/)
	})

	it("uses malformed JSON for required nonempty string segments the router cannot omit", () => {
		const { valid, invalid } = buildContractRequests({
			method: "DELETE",
			path: "/examples/{group}/{name}",
			inputSchema: z.object({ group: z.string().min(1), name: z.string().min(1) }),
		})
		expect(valid.path).toMatch(/^\/examples\/[^/]+\/[^/]+$/)
		expect(invalid).toEqual({ path: valid.path, malformedJson: "{" })
	})
})
