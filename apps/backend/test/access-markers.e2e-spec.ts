import { RequestMethod } from "@nestjs/common"
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants"
import { DiscoveryModule, DiscoveryService, MetadataScanner, Reflector } from "@nestjs/core"
import { Test, type TestingModule } from "@nestjs/testing"
import { afterAll, beforeAll, describe, expect, it } from "@jest/globals"

import { AppModule } from "@/app.module"
import { db } from "@/common/database/database.client"
import { DiagnosticsModule } from "@/modules/v1/diagnostics/diagnostics.module"
import { ACCESS_MARKERS, resolveAccessMarker } from "@/shared/guards/access-marker"

/**
 * Every route the app registers states who may call it. The lint rule catches
 * a missing marker in source; this test asks the running module graph, so a
 * route added some other way (a new decorator, a dynamic module) is covered.
 */
describe("every Nest route carries exactly one access marker", () => {
	let moduleRef: TestingModule
	let routes: { route: string; method: string; result: ReturnType<typeof resolveAccessMarker> }[]

	beforeAll(async () => {
		// DiagnosticsModule only loads when NODE_ENV is development, so add it
		// here: its raw routes must carry a marker too.
		moduleRef = await Test.createTestingModule({
			imports: [AppModule, DiagnosticsModule, DiscoveryModule],
		})
			.overrideProvider(db)
			.useValue({})
			.compile()

		const discovery = moduleRef.get(DiscoveryService)
		const scanner = moduleRef.get(MetadataScanner)
		const reflector = moduleRef.get(Reflector)
		routes = []
		for (const wrapper of discovery.getControllers()) {
			const { instance, metatype } = wrapper
			if (!instance || !metatype) continue
			const prototype = Object.getPrototypeOf(instance) as object
			for (const name of scanner.getAllMethodNames(prototype)) {
				const handler = (prototype as Record<string, unknown>)[name]
				if (typeof handler !== "function") continue
				if (Reflect.getMetadata(PATH_METADATA, handler) === undefined) continue
				const method = RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number]
				routes.push({
					route: `${metatype.name}.${name}`,
					method: method ?? "?",
					result: resolveAccessMarker(reflector, handler, metatype),
				})
			}
		}
	})

	afterAll(async () => {
		await moduleRef?.close()
	})

	it("finds the app's routes", () => {
		// 21 contract handlers plus the two raw diagnostics routes today.
		expect(routes.length).toBeGreaterThanOrEqual(23)
		expect(routes.map(r => r.route)).toEqual(
			expect.arrayContaining([
				"MeController.getPermissions",
				"FeaturePreviewController.getFeaturePreview",
				"TicketsController.submitTicket",
				"DiagnosticsController.getSentryStatus",
			])
		)
	})

	it("has no route without a marker, or with two", () => {
		const unmarked = routes
			.filter(r => !r.result.ok)
			.map(r => `${r.method} ${r.route}: ${r.result.ok ? "" : r.result.reason}`)
		expect(unmarked).toEqual([])
	})

	it("names the four markers in the failure message source", () => {
		expect(ACCESS_MARKERS).toMatch(
			/@RequirePermissions.*@Authenticated.*@OptionalAuth.*@AllowAnonymous/
		)
	})
})
