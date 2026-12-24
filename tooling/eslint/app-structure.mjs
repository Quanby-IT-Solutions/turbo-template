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
 *   TanStack Query, oRPC, the typed API client or `@repo/contracts`. Data and
 *   logic live in a `features/<name>/` module that the route renders. Route
 *   entry files may re-export a feature's default.
 *
 * `classifyProgram`, `isRouteEntry` and `isRouteLogicImport` are the single
 * definitions: the rules and the structural test (`app-structure.test.mjs`,
 * which ignores `eslint-disable`) both use them.
 */

const BARREL_MESSAGE =
	"This file only re-exports. Barrel files are not allowed in apps/: import from the source file directly (package entrypoints in packages/ are the exception)."

const TYPE_ONLY_MESSAGE =
	"This file only exports types, interfaces or enums. Type-only files are not allowed in apps/: move them next to their only consumer, or into @repo/contracts if several apps share them."

const THIN_ROUTE_MESSAGE =
	"Routes in app/ stay thin: `{{source}}` is data/logic. Move it into a features/<name>/ module and render that from the route. (`@/services/...` framework wiring stays allowed.)"

/** Imports a route file may not make: data fetching, API clients and API types. */
const LOGIC_IMPORTS = [
	/^@tanstack\/(react-query|query-core)(\/|$)/,
	/^@orpc\//,
	/^@repo\/contracts(\/|$)/,
	/^@\/core\/lib\/api-(client|server)$/,
]

/** True for an import a route file in `app/` may not make. */
export const isRouteLogicImport = (/** @type {string} */ source) =>
	LOGIC_IMPORTS.some(pattern => pattern.test(source))

const ROUTE_FILE =
	/^(page|layout|route|loading|error|global-error|not-found|template|default|forbidden|unauthorized)\.[jt]sx?$/

/**
 * Next.js route entry files (`page`, `layout`, `route`, ...) under `app/`. They
 * may re-export a feature's default (`export { default } from "@/features/..."`):
 * the file must exist at that path, so "import it directly" does not apply.
 */
export const isRouteEntry = (/** @type {string} */ file) => {
	const segments = file.split(/[\\/]/)
	const name = segments.pop() ?? ""
	return segments.includes("app") && ROUTE_FILE.test(name)
}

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
	"TSModuleDeclaration",
	"TSDeclareFunction",
])

/** `"use client"`, `"use server"`, `"use strict"`. */
const isDirective = (/** @type {unknown} */ statement) =>
	get(statement, "type") === "ExpressionStatement" &&
	typeof get(statement, "directive") === "string"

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

/** Statements that neither declare nor export anything of their own. */
const isNeutral = (/** @type {unknown} */ statement) =>
	get(statement, "type") === "ImportDeclaration" ||
	isDirective(statement) ||
	isEmptyExport(statement)

/** A declaration that produces no runtime value (enums count, as the rule says). */
function isTypeLevelDeclaration(/** @type {unknown} */ node) {
	const type = String(get(node, "type"))
	if (TYPE_DECLARATIONS.has(type)) return true
	// `declare const x: T`
	return type === "VariableDeclaration" && get(node, "declare") === true
}

/** `export * from`, `export { a } from`, `export { a }`, `export default importedBinding`. */
function isReExport(/** @type {unknown} */ statement) {
	const type = get(statement, "type")
	if (type === "ExportAllDeclaration") return true
	if (type === "ExportDefaultDeclaration")
		return get(get(statement, "declaration"), "type") === "Identifier"
	return isSpecifierExport(statement) && !isEmptyExport(statement)
}

/** `export interface …`, `export declare …`, `export default interface …`. */
function isTypeLevelExport(/** @type {unknown} */ statement) {
	const type = get(statement, "type")
	if (type !== "ExportNamedDeclaration" && type !== "ExportDefaultDeclaration") return false
	const declaration = get(statement, "declaration")
	return !isNil(declaration) && isTypeLevelDeclaration(declaration)
}

/**
 * What kind of file a program is: a barrel, a type-only file, or neither.
 *
 * A file qualifies only when every statement is neutral (an import, a
 * directive, `export {}`), a type-level declaration or export, or a re-export,
 * and it exports something. Then it is type-only if it declares any types, and
 * a barrel otherwise.
 * @param {unknown} program an ESTree `Program`
 * @returns {"barrel" | "type-only" | null}
 */
export function classifyProgram(program) {
	const body = get(program, "body")
	if (!Array.isArray(body) || body.length === 0) return null

	const qualifies = body.every(
		statement =>
			isNeutral(statement) ||
			isTypeLevelDeclaration(statement) ||
			isTypeLevelExport(statement) ||
			isReExport(statement)
	)
	if (!qualifies) return null

	const exportsAny = body.some(statement => isTypeLevelExport(statement) || isReExport(statement))
	if (!exportsAny) return null

	const declaresTypes = body.some(
		statement => isTypeLevelDeclaration(statement) || isTypeLevelExport(statement)
	)
	return declaresTypes ? "type-only" : "barrel"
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
					if (kind === "barrel" && isRouteEntry(context.filename)) return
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
		/** @param {unknown} node @param {unknown} source */
		const check = (node, source) => {
			if (typeof source !== "string" || !isRouteLogicImport(source)) return
			context.report({
				node: /** @type {import("eslint").Rule.Node} */ (node),
				messageId: "logic",
				data: { source },
			})
		}
		return {
			ImportDeclaration: node => check(node, node.source.value),
			ExportNamedDeclaration: node => check(node, node.source?.value),
			ExportAllDeclaration: node => check(node, node.source.value),
			ImportExpression: node => check(node, get(node.source, "value")),
			// `require("@tanstack/react-query")`
			CallExpression: node => {
				if (get(node.callee, "name") === "require") check(node, get(node.arguments[0], "value"))
			},
			// `typeof import("@repo/contracts")`
			TSImportType: (/** @type {import("eslint").Rule.Node} */ node) => {
				const argument = get(node, "argument")
				check(node, get(get(argument, "literal"), "value") ?? get(argument, "value"))
			},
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
 * For the app presets (nest, next).
 * @type {import("eslint").Linter.Config}
 */
export const appFileStructure = {
	// Declaration files included: an ambient one exports nothing and is not
	// flagged, but renaming a type-only module to `.d.ts` does not escape.
	files: ["**/*.{ts,tsx,mts,cts,jsx}"],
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
