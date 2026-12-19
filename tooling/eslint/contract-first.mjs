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
// Every route-mapping decorator `@nestjs/common` exports (`@Sse()` is a GET).
const ROUTE_DECORATORS = new Set([
	"Get",
	"Post",
	"Put",
	"Patch",
	"Delete",
	"All",
	"Head",
	"Options",
	"Search",
	"Sse",
	"RequestMapping",
	"QueryMethod",
	"Propfind",
	"Proppatch",
	"Mkcol",
	"Copy",
	"Move",
	"Lock",
	"Unlock",
])

/**
 * @param {unknown} node
 * @param {string} key
 * @returns {unknown}
 */
const get = (node, key) => /** @type {unknown} */ (Reflect.get(Object(node), key))

/**
 * The static name of a key: `x.name`, `x["name"]`, ``x[`name`]`` or `{ name }`.
 * @param {unknown} key
 * @param {boolean} computed
 * @returns {string | undefined}
 */
function keyName(key, computed) {
	const type = get(key, "type")
	if (type === "Identifier" && !computed) {
		const name = get(key, "name")
		return typeof name === "string" ? name : undefined
	}
	if (type === "Literal") {
		const value = get(key, "value")
		return typeof value === "string" ? value : undefined
	}
	if (type === "TemplateLiteral") {
		const expressions = get(key, "expressions")
		const quasis = get(key, "quasis")
		if (Array.isArray(expressions) && expressions.length === 0 && Array.isArray(quasis)) {
			const cooked = get(get(quasis[0], "value"), "cooked")
			return typeof cooked === "string" ? cooked : undefined
		}
	}
	return undefined
}

/** @param {unknown} node */
const propertyName = node => keyName(get(node, "property"), get(node, "computed") === true)

/**
 * Names pulled out by `const { a, b: c } = ...`.
 * @param {unknown} pattern
 * @returns {{ name: string, node: unknown }[]}
 */
function destructuredKeys(pattern) {
	if (get(pattern, "type") !== "ObjectPattern") return []
	const properties = get(pattern, "properties")
	if (!Array.isArray(properties)) return []
	/** @type {{ name: string, node: unknown }[]} */
	const keys = []
	for (const property of properties) {
		if (get(property, "type") !== "Property") continue
		const name = keyName(get(property, "key"), get(property, "computed") === true)
		if (name) keys.push({ name, node: property })
	}
	return keys
}

/** @param {unknown} node */
const isGlobalObject = node => {
	const name = get(node, "name")
	return get(node, "type") === "Identifier" && typeof name === "string" && GLOBAL_OBJECTS.has(name)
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
		/** @param {unknown} node */
		const report = node =>
			context.report({
				node: /** @type {import("eslint").Rule.Node} */ (node),
				messageId: "rawFetch",
			})
		return {
			// A `fetch` that resolves to no local binding is the global one.
			// `typeof fetch` in a type position is not a call and is left alone.
			"Program:exit"(node) {
				const scope = context.sourceCode.getScope(node)
				for (const reference of scope.through) {
					if (reference.identifier.name !== "fetch") continue
					if (get(get(reference.identifier, "parent"), "type") === "TSTypeQuery") continue
					report(reference.identifier)
				}
			},
			// `window.fetch`, `globalThis["fetch"]`, ``self[`fetch`]``
			"MemberExpression"(node) {
				if (isGlobalObject(node.object) && propertyName(node) === "fetch") report(node)
			},
			// `const { fetch } = window`, `const { fetch: f } = globalThis`
			"VariableDeclarator"(node) {
				if (!isGlobalObject(node.init)) return
				for (const key of destructuredKeys(node.id)) if (key.name === "fetch") report(key.node)
			},
			// `Reflect.get(globalThis, "fetch")`
			"CallExpression"(node) {
				const callee = node.callee
				if (
					callee.type === "MemberExpression" &&
					get(callee.object, "name") === "Reflect" &&
					propertyName(callee) === "get" &&
					isGlobalObject(node.arguments[0]) &&
					keyName(node.arguments[1], true) === "fetch"
				) {
					report(node)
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
		schema: [
			{
				type: "object",
				properties: { reExportsOnly: { type: "boolean" } },
				additionalProperties: false,
			},
		],
	},
	create(context) {
		/** @type {unknown} */
		const options = context.options[0]
		const reExportsOnly = get(options, "reExportsOnly") === true
		/** Local names bound to `import * as x from "@nestjs/common"`. */
		const namespaces = new Set()
		/** @param {unknown} node @param {string} name */
		const report = (node, name) =>
			context.report({
				node: /** @type {import("eslint").Rule.Node} */ (node),
				messageId: "rawRoute",
				data: { name },
			})
		/** @param {unknown} specifierName */
		const nameOf = specifierName => keyName(specifierName, true) ?? keyName(specifierName, false)
		return {
			// Re-exporting a route decorator would launder it past this rule.
			ExportNamedDeclaration(node) {
				if (node.source?.value !== "@nestjs/common") return
				for (const specifier of node.specifiers) {
					const name = nameOf(specifier.local)
					if (name && ROUTE_DECORATORS.has(name)) report(specifier, name)
				}
			},
			ExportAllDeclaration(node) {
				if (node.source.value === "@nestjs/common") report(node, "*")
			},
			// Importing the decorator is enough: aliases (`Get as Read`) included.
			ImportDeclaration(node) {
				if (reExportsOnly || node.source.value !== "@nestjs/common") return
				for (const specifier of node.specifiers) {
					if (specifier.type === "ImportNamespaceSpecifier") {
						namespaces.add(specifier.local.name)
						continue
					}
					if (specifier.type !== "ImportSpecifier") continue
					const name = nameOf(specifier.imported)
					if (name && ROUTE_DECORATORS.has(name)) report(specifier, name)
				}
			},
			// Namespace use anywhere: `@common.Get()`, `const G = common.Get`.
			MemberExpression(node) {
				if (reExportsOnly || !namespaces.has(get(node.object, "name"))) return
				const name = propertyName(node)
				if (name && ROUTE_DECORATORS.has(name)) report(node, name)
			},
			// `const { Post } = common`
			VariableDeclarator(node) {
				if (reExportsOnly || !namespaces.has(get(node.init, "name"))) return
				for (const key of destructuredKeys(node.id)) {
					if (ROUTE_DECORATORS.has(key.name)) report(key.node, key.name)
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

/**
 * For the backend preset: no file under `src/` may re-export a route
 * decorator, which would let a feature module import it from elsewhere.
 * @type {import("eslint").Linter.Config}
 */
export const routeReExportBan = {
	files: ["src/**/*.ts"],
	ignores: ["src/modules/**", "**/*.spec.ts", "**/*.e2e-spec.ts"],
	plugins: { "contract-first": contractFirstPlugin },
	rules: { "contract-first/no-raw-routes": ["error", { reExportsOnly: true }] },
}
