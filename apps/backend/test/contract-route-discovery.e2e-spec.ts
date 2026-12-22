import { Controller } from "@nestjs/common"
import { Test, type TestingModule } from "@nestjs/testing"
import { afterAll, beforeAll, describe, expect, it } from "@jest/globals"
import { oc } from "@orpc/contract"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { z } from "zod"

import { Authenticated } from "@/shared/decorators/authenticated.decorator"

import { discoverContractRoutes } from "./contract-route-discovery"

const input = z.object({ id: z.string() })
const read = oc.route({ method: "GET", path: "/v1/widgets/{id}" }).input(input)
const add = oc.route({ method: "POST", path: "/v1/widgets/{id}" })
const duplicate = oc.route({ method: "GET", path: "/v1/duplicate" })

@Controller()
class FixtureController {
	@Authenticated()
	@Implement(read)
	find() {
		return implement(read).handler(() => null)
	}

	@Implement(add)
	create() {
		return implement(add).handler(() => null)
	}

	@Authenticated()
	@Implement(duplicate)
	first() {
		return implement(duplicate).handler(() => null)
	}

	@Authenticated()
	@Implement(duplicate)
	second() {
		return implement(duplicate).handler(() => null)
	}
}

describe("contract route discovery", () => {
	let app: TestingModule
	beforeAll(async () => {
		app = await Test.createTestingModule({
			controllers: [FixtureController],
		}).compile()
	})
	afterAll(async () => {
		await app.close()
	})

	it("walks nested procedures and matches the correct method on a parameterized path", () => {
		const routes = discoverContractRoutes(app, { fresh: { widgets: { read } } })
		expect(routes).toEqual([
			{
				id: "fresh.widgets.read",
				path: "/api/v1/widgets/{id}",
				method: "GET",
				inputSchema: input,
				handler: FixtureController.prototype.find,
				access: { kind: "authenticated" },
			},
		])
	})

	it("fails when a newly added procedure has no handler", () => {
		const remove = oc.route({ method: "DELETE", path: "/v1/widgets/{id}" })
		expect(() => discoverContractRoutes(app, { read, remove })).toThrow(/remove.*0 handlers/)
	})

	it("fails when a handler has no access marker", () => {
		expect(() => discoverContractRoutes(app, { add })).toThrow(/add.*missing/)
	})

	it("fails when multiple handlers match", () => {
		expect(() => discoverContractRoutes(app, { duplicate })).toThrow(/duplicate.*2 handlers/)
	})
})
