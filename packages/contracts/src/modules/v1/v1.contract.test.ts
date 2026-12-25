import { describe, expect, it } from "vitest"

import { v1Contract } from "./v1.contract.js"

describe("anonymous routes", () => {
	it.each([
		["health.check", v1Contract.health.check],
		["ticket.submit", v1Contract.ticket.submit],
	])("%s documents no security requirement", (_name, procedure) => {
		const { spec } = procedure["~orpc"].route
		if (typeof spec !== "function") throw new Error("Expected an OpenAPI override")

		expect(spec({ operationId: "probe", security: [{ cookie: [] }] })).toEqual({
			operationId: "probe",
			security: [],
		})
	})
})

describe("personal routes", () => {
	it.each(Object.entries(v1Contract.example.todo))(
		"example.todo.%s keeps the default security requirement",
		(_name, procedure) => {
			expect(procedure["~orpc"].route.spec).toBeUndefined()
		}
	)
})
