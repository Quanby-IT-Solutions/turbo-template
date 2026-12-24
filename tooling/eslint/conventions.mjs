import * as path from "node:path"

import { PROJECT_ROOT } from "./project-root.mjs"

/**
 * Naming and class conventions, checked instead of described.
 *
 * - `conventions/kebab-case-path`: every folder and file name of a TS/TSX file
 *   under `apps/` and `packages/` is kebab-case. Each dot-separated part of a
 *   file name is checked on its own (`todos.hooks.ts`, `use-x.lazy.test.ts`).
 * - `conventions/size-shorthand`: in apps/web, a class string with equal
 *   `w-*` and `h-*` (same variants) must use `size-*`.
 *
 * `namingProblem` and `sizePairs` are the single definitions: the rules and
 * the structural test in `conventions.test.mjs` both use them.
 */

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/

/**
 * Allowed exceptions to kebab-case, by folder segment.
 * - Next.js App Router conventions, under `apps/web/app/` only: route groups
 *   `(group)`, dynamic segments `[param]`, `[...param]`, `[[...param]]`,
 *   parallel-route slots `@slot`, intercepting routes `(.)x`, `(..)x`,
 *   `(...)x`, private folders `_x`, the `~offline` fallback, and dotted route
 *   folders such as `.well-known` or `sitemap.xml`. The name inside is still
 *   kebab-case.
 * - Jest's `__tests__` and `__mocks__` folders.
 * - Drizzle-generated migration folders under `packages/db/src/migrations/`
 *   (a timestamp plus a snake_case name, written by `drizzle-kit`). They hold
 *   SQL and JSON today; the exception keeps a generated TS file there legal.
 * Non-TS names (`Dockerfile`, `README.md`, dotfiles) are never checked: the
 * rule only sees TS/TSX files.
 */
const DRIZZLE_MIGRATION = /^\d{4,}_[a-z0-9_]+$/
const JEST_FOLDERS = new Set(["__tests__", "__mocks__"])
const NEXT_SEGMENT =
	/^(?:\((.+)\)|\[\[\.\.\.([^\]]+)\]\]|\[\.\.\.([^\]]+)\]|\[([^\]]+)\]|@(.+)|_(.+)|~(.+))$/

/** True when a folder under `apps/web/app/` follows a Next.js convention. */
function isNextRouteFolder(/** @type {string} */ folder) {
	// Intercepting routes: `(.)photo`, `(..)(..)photo`, `(...)photo`.
	let name = folder.replace(/^(\(\.{1,3}\))+/, "")
	const segment = NEXT_SEGMENT.exec(name)
	if (segment) name = segment.slice(1).find(Boolean) ?? ""
	// Dotted route folders: `.well-known`, `sitemap.xml`, `robots.txt`.
	return name
		.replace(/^\./, "")
		.split(".")
		.every(part => KEBAB.test(part))
}

/**
 * Why a repo-relative path is not kebab-case, or undefined when it is.
 * @param {string} relativePath a path from the repo root, `/`-separated
 * @returns {string | undefined}
 */
export function namingProblem(relativePath) {
	const parts = relativePath.split("/")
	const file = parts.pop() ?? ""
	const inMigrations = relativePath.startsWith("packages/db/src/migrations/")
	const inNextApp = relativePath.startsWith("apps/web/app/")
	for (const folder of parts.slice(1)) {
		if (KEBAB.test(folder) || JEST_FOLDERS.has(folder)) continue
		if (inMigrations && DRIZZLE_MIGRATION.test(folder)) continue
		if (inNextApp && isNextRouteFolder(folder)) continue
		return `folder \`${folder}\``
	}
	const stem = file.replace(/\.[cm]?[jt]sx?$/, "")
	for (const part of stem.split(".")) {
		if (!KEBAB.test(part)) return `file name \`${file}\``
	}
	return undefined
}

/**
 * Splits `md:!w-4` into its parts. The utility starts at the last `:` that is
 * followed by `w-` or `h-`, so a colon inside an arbitrary value stays in the
 * value. One pass, because a backtracking pattern is quadratic here.
 * @param {string} token
 */
function parseSide(token) {
	const parts = token.split(":")
	// A variant cannot be empty.
	const firstEmpty = parts.indexOf("")
	let at = firstEmpty === -1 ? parts.length - 1 : firstEmpty
	while (at >= 0 && !/^!?[wh]-/.test(parts[at] ?? "")) at--
	if (at < 0) return undefined
	let utility = parts.slice(at).join(":")
	const importantStart = utility.startsWith("!") ? "!" : ""
	utility = utility.slice(importantStart.length)
	const axis = utility.charAt(0)
	let value = utility.slice(2)
	const importantEnd = value.length > 1 && value.endsWith("!") ? "!" : ""
	value = value.slice(0, value.length - importantEnd.length)
	if (!value) return undefined
	const variants = parts
		.slice(0, at)
		.map(part => `${part}:`)
		.join("")
	return { variants, importantStart, axis, value, importantEnd }
}

/**
 * Equal `w-*`/`h-*` pairs in a class string, as `{ width, height, size }`.
 * Pairs only count within the same variant prefix and the same `!` position
 * (`md:w-4 h-4` is not a pair), and the replacement keeps both. `w-screen` and
 * `h-screen` are different values (100vw, 100vh), so `size-screen` is skipped.
 * @param {string} classes
 * @returns {{ width: string, height: string, size: string }[]}
 */
export function sizePairs(classes) {
	/** @type {Map<string, { w?: string, h?: string }>} */
	const groups = new Map()
	for (const token of classes.split(/\s+/)) {
		const parsed = parseSide(token)
		if (!parsed) continue
		const { variants, importantStart, axis, value, importantEnd } = parsed
		if (value === "screen") continue
		const key = [variants, importantStart, importantEnd, value].join("\u0000")
		const group = groups.get(key) ?? {}
		group[axis === "w" ? "w" : "h"] = token
		groups.set(key, group)
	}
	const pairs = []
	for (const [key, group] of groups) {
		if (!group.w || !group.h) continue
		const [variants = "", importantStart = "", importantEnd = "", value = ""] = key.split("\u0000")
		pairs.push({
			width: group.w,
			height: group.h,
			size: `${variants}${importantStart}size-${value}${importantEnd}`,
		})
	}
	return pairs
}

/** @type {import("eslint").Rule.RuleModule} */
const kebabCasePath = {
	meta: {
		type: "problem",
		docs: { description: "TS/TSX files and folders under apps/ and packages/ are kebab-case" },
		messages: {
			naming:
				"{{problem}} is not kebab-case. Rename it (lowercase words joined by `-`, e.g. `user-profile.tsx`). Allowed exceptions are listed in tooling/eslint/conventions.mjs.",
		},
		schema: [],
	},
	create(context) {
		return {
			Program(node) {
				const relative = path.relative(REPO_ROOT, context.filename).split(path.sep).join("/")
				if (relative.startsWith("..") || !/^(apps|packages)\//.test(relative)) return
				const problem = namingProblem(relative)
				if (problem) context.report({ node, messageId: "naming", data: { problem } })
			},
		}
	},
}

const REPO_ROOT = PROJECT_ROOT
const CLASS_FUNCTIONS = new Set(["cn", "clsx", "cva", "twMerge"])

/**
 * @param {unknown} node
 * @param {string} key
 * @returns {unknown}
 */
const get = (node, key) => /** @type {unknown} */ (Reflect.get(Object(node), key))

/** @type {import("eslint").Rule.RuleModule} */
const sizeShorthand = {
	meta: {
		type: "suggestion",
		docs: { description: "Equal w-* and h-* use the size-* utility" },
		messages: {
			size: "`{{width}} {{height}}` sets equal width and height: use `{{size}}` instead.",
		},
		schema: [],
	},
	create(context) {
		/** @param {unknown} node @param {unknown} text */
		const check = (node, text) => {
			if (typeof text !== "string") return
			for (const pair of sizePairs(text)) {
				context.report({
					node: /** @type {import("eslint").Rule.Node} */ (node),
					messageId: "size",
					data: pair,
				})
			}
		}
		/** Every string inside a class expression: literals, templates, ternaries, objects. */
		const visit = (/** @type {unknown} */ node) => {
			const type = get(node, "type")
			if (type === "Literal") return check(node, get(node, "value"))
			if (type === "TemplateLiteral") {
				const quasis = get(node, "quasis")
				if (Array.isArray(quasis)) for (const q of quasis) check(q, get(get(q, "value"), "cooked"))
				const expressions = get(node, "expressions")
				if (Array.isArray(expressions)) expressions.forEach(visit)
				return
			}
			if (type === "ConditionalExpression") {
				visit(get(node, "consequent"))
				return visit(get(node, "alternate"))
			}
			if (type === "LogicalExpression") return visit(get(node, "right"))
			if (type === "ArrayExpression") {
				const elements = get(node, "elements")
				if (Array.isArray(elements)) elements.forEach(visit)
				return
			}
			if (type === "ObjectExpression") {
				const properties = get(node, "properties")
				if (!Array.isArray(properties)) return
				for (const property of properties) {
					visit(get(property, "key"))
					visit(get(property, "value"))
				}
				return
			}
			if (type === "JSXExpressionContainer") return visit(get(node, "expression"))
			if (type === "CallExpression") return visitCall(node)
		}
		/** Class calls already checked, so a nested one is reported once. */
		const handled = new WeakSet()
		const visitCall = (/** @type {unknown} */ node) => {
			if (typeof node !== "object" || node === null || handled.has(node)) return
			handled.add(node)
			const callee = get(node, "callee")
			if (get(callee, "type") !== "Identifier" || !CLASS_FUNCTIONS.has(String(get(callee, "name"))))
				return
			const args = get(node, "arguments")
			if (Array.isArray(args)) args.forEach(visit)
		}
		return {
			JSXAttribute(/** @type {unknown} */ node) {
				const name = get(get(node, "name"), "name")
				if (typeof name === "string" && (name === "class" || /(^c|C)lassName$/.test(name))) {
					visit(get(node, "value"))
				}
			},
			// Attributes are visited first (they enclose their calls), so a call
			// reached from both places is in `handled` by the time it comes here.
			CallExpression(node) {
				visitCall(node)
			},
		}
	},
}

export const conventionsPlugin = {
	meta: { name: "conventions" },
	rules: { "kebab-case-path": kebabCasePath, "size-shorthand": sizeShorthand },
}

/**
 * For every app and package preset.
 * @type {import("eslint").Linter.Config}
 */
export const namingRule = {
	// Only the extensions the presets parse; the structural test covers the rest.
	files: ["**/*.{ts,tsx}"],
	plugins: { conventions: conventionsPlugin },
	rules: { "conventions/kebab-case-path": "error" },
}

/**
 * For the web preset (globs relative to apps/web). `core/components/ui/**` is
 * vendored shadcn: it is excluded rather than reformatted.
 * @type {import("eslint").Linter.Config}
 */
export const sizeShorthandRule = {
	files: ["**/*.{ts,tsx}"],
	ignores: ["core/components/ui/**"],
	plugins: { conventions: conventionsPlugin },
	rules: { "conventions/size-shorthand": "error" },
}
