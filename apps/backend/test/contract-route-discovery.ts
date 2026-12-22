import { RequestMethod, type INestApplicationContext } from "@nestjs/common"
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants"
import { DiscoveryService, MetadataScanner, ModulesContainer, Reflector } from "@nestjs/core"
import { posix } from "node:path"
import {
	fallbackContractConfig,
	isContractProcedure,
	type AnyContractRouter,
	type AnySchema,
	type Route,
} from "@orpc/contract"
import { toNestPattern } from "@orpc/nest"

import { v1Contract } from "@repo/contracts"

import {
	ACCESS_MARKERS,
	resolveAccessMarker,
	type AccessMarker,
} from "@/shared/guards/access-marker"

interface ContractProcedure {
	id: string
	method: NonNullable<Route["method"]>
	path: `/api/${string}`
	inputSchema: AnySchema | undefined
}

export interface ContractRoute extends ContractProcedure {
	access: AccessMarker
	handler: Parameters<typeof resolveAccessMarker>[1]
}

function controllerBindings(app: INestApplicationContext, reflector: Reflector) {
	const discovery = new DiscoveryService(app.get(ModulesContainer))
	const scanner = new MetadataScanner()
	const bindings = []
	for (const { metatype } of discovery.getControllers()) {
		if (!metatype) continue
		const prototype = metatype.prototype as Record<string, unknown>
		const prefix = reflector.get<string | string[]>(PATH_METADATA, metatype)
		for (const name of scanner.getAllMethodNames(prototype)) {
			const handler = prototype[name]
			if (typeof handler !== "function") continue
			const path = reflector.get<string | string[]>(PATH_METADATA, handler)
			if (path === undefined) continue
			const method = RequestMethod[reflector.get<RequestMethod>(METHOD_METADATA, handler)]
			for (const base of [prefix].flat()) {
				for (const suffix of [path].flat()) {
					bindings.push({
						method,
						path: posix.join("/api", base, suffix),
						handler,
						controller: metatype,
					})
				}
			}
		}
	}
	return bindings
}

export function listContractProcedures(
	contract: AnyContractRouter = v1Contract
): ContractProcedure[] {
	const routes: ContractProcedure[] = []
	function visit(node: AnyContractRouter, id: string) {
		if (!isContractProcedure(node)) {
			for (const [key, child] of Object.entries(node)) visit(child, id ? `${id}.${key}` : key)
			return
		}
		const { route } = node["~orpc"]
		const inputSchema = node["~orpc"].inputSchema as AnySchema | undefined
		if (!route.path) throw new Error(`${id} has no HTTP path`)
		const method = fallbackContractConfig("defaultMethod", route.method)
		routes.push({ id, method, path: `/api${route.path}`, inputSchema })
	}
	visit(contract, "")
	return routes
}

export function discoverContractRoutes(
	app: INestApplicationContext,
	contract: AnyContractRouter = v1Contract
): ContractRoute[] {
	const reflector = app.get(Reflector)
	const bindings = controllerBindings(app, reflector)
	return listContractProcedures(contract).map(procedure => {
		const { id, method, path } = procedure
		const pattern = toNestPattern(path)
		const matches = bindings.filter(
			binding => binding.method === method && binding.path === pattern
		)
		const label = `${id} (${method} ${path})`
		const [match] = matches
		if (!match || matches.length !== 1)
			throw new Error(`${label} matched ${matches.length} handlers`)
		const access = resolveAccessMarker(reflector, match.handler, match.controller)
		if (!access.ok)
			throw new Error(
				`${label} access marker is ${access.reason}. Declare exactly one of ${ACCESS_MARKERS}.`
			)
		return { ...procedure, access: access.marker, handler: match.handler }
	})
}
