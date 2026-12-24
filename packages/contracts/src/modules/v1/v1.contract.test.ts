import { describe, expect, it } from "vitest"

import { v1Contract } from "./v1.contract.js"

describe("anonymous routes", () => {
	it.each([
		["health.check", v1Contract.health.check],
		["example.todo.list", v1Contract.example.todo.list],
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
