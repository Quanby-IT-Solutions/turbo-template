/**
 * Contracts are the single source of truth, enforced at both ends:
 *
 * - Web (`contract-first/no-raw-fetch`): product code under `features/` and
 *   `app/` reaches the backend only through the typed client derived from the
 *   `@repo/contracts` router, never a raw `fetch(`. The one listed exception is
 *   the connectivity probe.
 * - Backend (`contract-first/no-raw-routes`): feature modules implement
 *   contract routes with `@Implement`, never a plain Nest route decorator. The
 *   one listed exception is the development-only diagnostics controller, which
 *   deliberately has no contract.
 *
 * Plugin rules rather than `no-restricted-syntax`: that rule's options are
 * owned by `anyGuidance` (type-safety.mjs), and a later block would replace them.
 */

const FETCH_MESSAGE =
	"Call the backend through the typed client: `api` from `@/core/lib/api-client` (browser) or `createServerApiClient()` from `@/core/lib/api-server` (server components). A missing route belongs in `@repo/contracts` first."

const ROUTE_MESSAGE =
	"`@{{name}}` bypasses the contract. Add the route to `@repo/contracts` first, then implement it with `@Implement(contract.x)`."

const GLOBAL_OBJECTS = new Set(["window", "globalThis", "self"])
const ROUTE_DECORATORS = new Set([
	"Get",
	"Post",
	"Put",
	"Patch",
	"Delete",
	"All",
	"Head",
	"Options",
])

/**
 * @param {unknown} node
 * @returns {string | undefined} the property name of a `x.name` / `x["name"]` member
 */
function propertyName(node) {
	const property = /** @type {unknown} */ (Reflect.get(Object(node), "property"))
	const type = /** @type {unknown} */ (Reflect.get(Object(property), "type"))
	if (type === "Identifier") {
		const name = /** @type {unknown} */ (Reflect.get(Object(property), "name"))
		return typeof name === "string" ? name : undefined
	}
	if (type === "Literal") {
		const value = /** @type {unknown} */ (Reflect.get(Object(property), "value"))
		return typeof value === "string" ? value : undefined
	}
	return undefined
}

/** @type {import("eslint").Rule.RuleModule} */
const noRawFetch = {
	meta: {
		type: "problem",
		docs: { description: "Product code calls the backend through the typed contract client" },
		messages: { rawFetch: FETCH_MESSAGE },
		schema: [],
	},
	create(context) {
		return {
			// A `fetch` that resolves to no local binding is the global one.
			"Program:exit"(node) {
				const scope = context.sourceCode.getScope(node)
				for (const reference of scope.through) {
					if (reference.identifier.name === "fetch") {
						context.report({ node: reference.identifier, messageId: "rawFetch" })
					}
				}
			},
			"MemberExpression"(node) {
				const object = node.object
				if (
					object.type === "Identifier" &&
					GLOBAL_OBJECTS.has(object.name) &&
					propertyName(node) === "fetch"
				) {
					context.report({ node, messageId: "rawFetch" })
				}
			},
		}
	},
}

/** @type {import("eslint").Rule.RuleModule} */
const noRawRoutes = {
	meta: {
		type: "problem",
		docs: { description: "Feature modules implement contract routes, not plain Nest routes" },
		messages: { rawRoute: ROUTE_MESSAGE },
		schema: [],
	},
	create(context) {
		return {
			// Importing the decorator is enough: aliases (`Get as Read`) included.
			"ImportDeclaration"(node) {
				if (node.source.value !== "@nestjs/common") return
				for (const specifier of node.specifiers) {
					if (specifier.type !== "ImportSpecifier") continue
					const imported = specifier.imported
					const name = imported.type === "Identifier" ? imported.name : String(imported.value)
					if (ROUTE_DECORATORS.has(name)) {
						context.report({ node: specifier, messageId: "rawRoute", data: { name } })
					}
				}
			},
			// Namespace use: `@common.Get()`.
			"Decorator > CallExpression > MemberExpression.callee"(
				/** @type {import("eslint").Rule.Node} */ node
			) {
				const name = propertyName(node)
				if (name && ROUTE_DECORATORS.has(name)) {
					context.report({ node, messageId: "rawRoute", data: { name } })
				}
			},
		}
	},
}

export const contractFirstPlugin = {
	meta: { name: "contract-first" },
	rules: { "no-raw-fetch": noRawFetch, "no-raw-routes": noRawRoutes },
}

/**
 * For the web preset (globs relative to apps/web).
 * @type {import("eslint").Linter.Config}
 */
export const webFetchBan = {
	files: ["features/**/*.{js,mjs,ts,tsx}", "app/**/*.{js,mjs,ts,tsx}"],
	ignores: [
		// The connectivity probe pings the health URL with a bare request on
		// purpose: it measures reachability, not an API call.
		"features/pwa/lib/use-online-status.ts",
		"**/*.test.{ts,tsx}",
	],
	plugins: { "contract-first": contractFirstPlugin },
	rules: { "contract-first/no-raw-fetch": "error" },
}

/**
 * For the backend preset (globs relative to apps/backend).
 * @type {import("eslint").Linter.Config}
 */
export const rawRouteBan = {
	files: ["src/modules/**/*.ts"],
	ignores: [
		// Development-only and not part of the API surface; see its doc comment.
		"src/modules/v1/diagnostics/diagnostics.controller.ts",
		"**/*.spec.ts",
		"**/*.e2e-spec.ts",
	],
	plugins: { "contract-first": contractFirstPlugin },
	rules: { "contract-first/no-raw-routes": "error" },
}
