import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { z } from "zod"

import { v1Contract } from "../modules/v1/v1.contract.js"
import { arbitrariesFor } from "./zod-arbitrary.js"

/** Every input schema in the router, so a new procedure is probed without being listed here. */
function requestSchemas(node: unknown, path: string[] = []): [string, z.ZodType][] {
	if (typeof node !== "object" || node === null) return []
	if ("~orpc" in node) {
		const procedure = node["~orpc"]
		if (typeof procedure !== "object" || procedure === null) return []
		if (!("inputSchema" in procedure) || procedure.inputSchema === undefined) return []
		if (!(procedure.inputSchema instanceof z.ZodType)) {
			throw new Error(`${path.join(".")} has a request schema that is not a Zod schema`)
		}
		return [[path.join("."), procedure.inputSchema]]
	}
	return Object.entries(node).flatMap(([key, child]) => requestSchemas(child, [...path, key]))
}

const schemas = requestSchemas(v1Contract)

it("finds the request schemas in the router", () => {
	expect(schemas.map(([name]) => name)).toEqual(
		expect.arrayContaining(["ticket.submit", "rbac.roles.create"])
	)
})

describe.each(schemas)("request schema %s", (_name, schema) => {
	const { valid, edges, invalid } = arbitrariesFor(schema)

	it("accepts generated and boundary inputs, and its output re-parses unchanged", async () => {
		await fc.assert(
			fc.property(valid, input => {
				const once = schema.parse(input)
				expect(schema.parse(once)).toStrictEqual(once)
			}),
			{ examples: edges.map((edge): [unknown] => [edge]), numRuns: 200 }
		)
	})

	it("rejects every input just outside a boundary", () => {
		expect(invalid.length).toBeGreaterThan(0)
		for (const input of invalid) {
			expect(schema.safeParse(input).success, JSON.stringify(input)?.slice(0, 200)).toBe(false)
		}
	})
})
