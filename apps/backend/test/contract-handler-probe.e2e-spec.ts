import { describe, expect, it } from "@jest/globals"

import { createContractHandlerProbe } from "./contract-handler-probe"

describe("contract handler observation", () => {
	it("observes the procedure callback while preserving its receiver and result", () => {
		const definition = {
			label: "fixture",
			handler(input: string) {
				return `${this.label}:${input}`
			},
		}
		const procedure = { "~orpc": definition }
		const probe = createContractHandlerProbe()
		probe.begin(true)
		expect(probe.observe(procedure)).toBe(procedure)
		expect(definition.handler("value")).toBe("fixture:value")
		expect(probe.entries()).toBe(1)
	})

	it("records an unexpected callback entry before any fixture effect", () => {
		let effects = 0
		const procedure = { "~orpc": { handler: () => ++effects } }
		const probe = createContractHandlerProbe()
		probe.begin(false)
		probe.observe(procedure)
		expect(() => procedure["~orpc"].handler()).toThrow("Unexpected contract handler entry")
		expect(probe.entries()).toBe(1)
		expect(effects).toBe(0)
	})
})
