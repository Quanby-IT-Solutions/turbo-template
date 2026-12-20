/**
 * App structure, enforced instead of described.
 *
 * - `app-structure/no-barrel`: a file in `apps/` whose statements are only
 *   re-exports (`export … from`, `export *`, or import-then-export) is an error,
 *   whatever it is named. Import from the source file directly. Package
 *   entrypoints (`packages/*`) are where public re-exports belong.
 * - `app-structure/no-type-only-file`: a file in `apps/` that exports only
 *   types, interfaces or enums, with no runtime code, is an error. Put the types
 *   next to their only consumer, or in `@repo/contracts` when apps share them.
 * - `app-structure/thin-routes`: a file under apps/web `app/` may not import
 *   TanStack Query, the typed API client or `@repo/contracts`. Data and logic
 *   live in a `features/<name>/` module that the route renders.
 *
 * `classifyProgram` is the single definition: the rules and the structural
 * test (`app-structure.test.mjs`, which ignores `eslint-disable`) both use it.
 */

const BARREL_MESSAGE =
	"This file only re-exports. Barrel files are not allowed in apps/: import from the source file directly (package entrypoints in packages/ are the exception)."

const TYPE_ONLY_MESSAGE =
	"This file only exports types. Type-only files are not allowed in apps/: move the types next to their only consumer, or into @repo/contracts if several apps share them."

const THIN_ROUTE_MESSAGE =
	"Routes in app/ stay thin: `{{source}}` is data/logic. Move it into a features/<name>/ module and render that from the route. (`@/services/...` framework wiring stays allowed.)"

/** Imports a route file may not make: data fetching and API types. */
const LOGIC_IMPORTS = [
	/^@tanstack\/react-query(\/|$)/,
	/^@repo\/contracts(\/|$)/,
	/^@\/core\/lib\/api-(client|server)$/,
]

/**
 * @param {unknown} node
 * @param {string} key
 * @returns {unknown}
 */
const get = (node, key) => /** @type {unknown} */ (Reflect.get(Object(node), key))

/** @param {unknown} value */
const isNil = value => value === null || value === undefined

const TYPE_DECLARATIONS = new Set([
	"TSTypeAliasDeclaration",
	"TSInterfaceDeclaration",
	"TSEnumDeclaration",
])

/** `export { a, b }` / `export type { a }` with no declaration. */
const isSpecifierExport = (/** @type {unknown} */ statement) =>
	get(statement, "type") === "ExportNamedDeclaration" && isNil(get(statement, "declaration"))

/** `export {}`: marks the file as a module; exports nothing. */
const isEmptyExport = (/** @type {unknown} */ statement) => {
	const specifiers = get(statement, "specifiers")
	return (
		isSpecifierExport(statement) &&
		isNil(get(statement, "source")) &&
		Array.isArray(specifiers) &&
		specifiers.length === 0
	)
}

/** A statement that passes something on: `export *`, `export { a } from`, `export { a }`. */
const isReExport = (/** @type {unknown} */ statement) =>
	get(statement, "type") === "ExportAllDeclaration" ||
	(isSpecifierExport(statement) && !isEmptyExport(statement))

/** True when every specifier of an export is type-only. */
function exportsOnlyTypes(/** @type {unknown} */ statement) {
	if (get(statement, "exportKind") === "type") return true
	const specifiers = get(statement, "specifiers")
	return (
		Array.isArray(specifiers) &&
		specifiers.length > 0 &&
		specifiers.every(specifier => get(specifier, "exportKind") === "type")
	)
}

/**
 * What kind of file a program is: a barrel, a type-only file, or neither.
 * @param {unknown} program an ESTree `Program`
 * @returns {"barrel" | "type-only" | null}
 */
export function classifyProgram(program) {
	const body = get(program, "body")
	if (!Array.isArray(body) || body.length === 0) return null
	const exportsAny = body.some(
		statement =>
			!isEmptyExport(statement) &&
			["ExportNamedDeclaration", "ExportAllDeclaration", "ExportDefaultDeclaration"].includes(
				String(get(statement, "type"))
			)
	)
	if (!exportsAny) return null

	const barrel = body.every(
		statement =>
			get(statement, "type") === "ImportDeclaration" ||
			isReExport(statement) ||
			isEmptyExport(statement)
	)
	if (barrel) return "barrel"

	const typeOnly = body.every(statement => {
		const type = String(get(statement, "type"))
		if (type === "ImportDeclaration" || TYPE_DECLARATIONS.has(type)) return true
		if (type === "ExportAllDeclaration") return get(statement, "exportKind") === "type"
		if (type !== "ExportNamedDeclaration") return false
		const declaration = get(statement, "declaration")
		if (!isNil(declaration)) return TYPE_DECLARATIONS.has(String(get(declaration, "type")))
		return exportsOnlyTypes(statement)
	})
	return typeOnly ? "type-only" : null
}

/**
 * @param {"barrel" | "type-only"} kind
 * @param {string} message
 * @returns {import("eslint").Rule.RuleModule}
 */
function fileKindRule(kind, message) {
	return {
		meta: {
			type: "problem",
			docs: { description: `No ${kind} files in apps/` },
			messages: { [kind]: message },
			schema: [],
		},
		create(context) {
			return {
				Program(node) {
					if (classifyProgram(node) === kind) context.report({ node, messageId: kind })
				},
			}
		},
	}
}

/** @type {import("eslint").Rule.RuleModule} */
const thinRoutes = {
	meta: {
		type: "problem",
		docs: { description: "Routes in app/ render features; they do not fetch or hold logic" },
		messages: { logic: THIN_ROUTE_MESSAGE },
		schema: [],
	},
	create(context) {
		/** @param {import("eslint").Rule.Node} node @param {unknown} source */
		const check = (node, source) => {
			if (typeof source !== "string") return
			if (LOGIC_IMPORTS.some(pattern => pattern.test(source))) {
				context.report({ node, messageId: "logic", data: { source } })
			}
		}
		return {
			ImportDeclaration: node => check(node, node.source.value),
			ExportNamedDeclaration: node => check(node, node.source?.value),
			ExportAllDeclaration: node => check(node, node.source.value),
			ImportExpression: node => check(node, get(node.source, "value")),
		}
	},
}

export const appStructurePlugin = {
	meta: { name: "app-structure" },
	rules: {
		"no-barrel": fileKindRule("barrel", BARREL_MESSAGE),
		"no-type-only-file": fileKindRule("type-only", TYPE_ONLY_MESSAGE),
		"thin-routes": thinRoutes,
	},
}

/**
 * For the app presets (nest, next). Declaration files are type-only by nature.
 * @type {import("eslint").Linter.Config}
 */
export const appFileStructure = {
	files: ["**/*.{ts,tsx,mts,cts}"],
	ignores: ["**/*.d.ts"],
	plugins: { "app-structure": appStructurePlugin },
	rules: {
		"app-structure/no-barrel": "error",
		"app-structure/no-type-only-file": "error",
	},
}

/**
 * For the web preset (globs relative to apps/web).
 * @type {import("eslint").Linter.Config}
 */
export const thinRouteRule = {
	files: ["app/**/*.{js,mjs,jsx,ts,tsx}"],
	plugins: { "app-structure": appStructurePlugin },
	rules: { "app-structure/thin-routes": "error" },
}
