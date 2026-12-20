/**
 * Timers spread by copy-paste: one deferral that "fixed" a flicker becomes a
 * hundred. Two rules keep them named and tested.
 *
 * - `timers/no-raw-timer`: `setTimeout`, `setInterval`, `setImmediate`,
 *   `requestAnimationFrame` and `requestIdleCallback` (and Node's `timers`
 *   modules) are errors in apps/web `features/` and `app/`. Use the helpers in
 *   `core/lib/timing/` and `core/hooks/use-timeout.ts`, which own their cleanup.
 * - `timers/no-zero-delay`: `setTimeout(fn)` / `setTimeout(fn, 0)` (and a zero
 *   `setInterval`) are errors everywhere in apps/web, core and tests included.
 *   A zero delay hides an ordering bug; fix the order at its source.
 *
 * Globals are resolved through scope analysis, so a local variable or
 * parameter named `setTimeout`, `window` or `self` is not mistaken for one.
 * Deliberate evasion (`Reflect.get(window, "setTimeout")`, `const w = window`)
 * is not chased: review catches that.
 */

const RAW_MESSAGE =
	"Raw `{{name}}` in product code. Use the named, tested helpers: `delay()` (abortable), `withTimeout()` (aborts a fetch) or `repeatEvery()` from `@/core/lib/timing/timing`, or `useTimeout()` (cleans up on unmount) from `@/core/hooks/use-timeout`."

const ZERO_MESSAGE =
	"A zero-delay timer hides an ordering bug: it only works because something else happens to finish first. Fix the ordering at its source (await it, use the right lifecycle, or pass a callback) instead of deferring."

const TIMERS = new Set([
	"setTimeout",
	"setInterval",
	"setImmediate",
	"requestAnimationFrame",
	"requestIdleCallback",
])
const DELAYED = new Set(["setTimeout", "setInterval"])
const GLOBAL_OBJECTS = new Set(["window", "globalThis", "self"])
const TIMER_MODULES = new Set(["timers", "node:timers", "timers/promises", "node:timers/promises"])

/**
 * @param {unknown} node
 * @param {string} key
 * @returns {unknown}
 */
const get = (node, key) => /** @type {unknown} */ (Reflect.get(Object(node), key))

/**
 * The static name of a key: `x.name`, `x["name"]`, `{ name }`.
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
	return undefined
}

/**
 * Identifier nodes in this file that refer to a global timer or global object,
 * excluding type positions such as `typeof setTimeout`. A reference is global
 * when it resolves to nothing, or to a global-scope variable this file does
 * not declare (a configured global such as `window` or the builtin
 * `globalThis`). A local `const window = ...` or parameter is not.
 * @param {import("eslint").Rule.RuleContext} context
 * @returns {Set<unknown>}
 */
function globalReferences(context) {
	const found = new Set()
	for (const scope of context.sourceCode.scopeManager.scopes) {
		for (const reference of scope.references) {
			const name = reference.identifier.name
			if (!TIMERS.has(name) && !GLOBAL_OBJECTS.has(name)) continue
			const variable = reference.resolved
			if (variable && !(variable.scope.type === "global" && variable.defs.length === 0)) continue
			if (get(get(reference.identifier, "parent"), "type") === "TSTypeQuery") continue
			found.add(reference.identifier)
		}
	}
	return found
}

/**
 * The global timer an expression refers to: `setTimeout` (unshadowed) or
 * `window.setTimeout` / `globalThis["setTimeout"]` with an unshadowed object.
 * @param {unknown} node
 * @param {Set<unknown>} globals
 * @returns {string | undefined}
 */
function timerName(node, globals) {
	if (get(node, "type") === "Identifier" && globals.has(node)) {
		const name = get(node, "name")
		return typeof name === "string" && TIMERS.has(name) ? name : undefined
	}
	if (get(node, "type") === "MemberExpression" && globals.has(get(node, "object"))) {
		const name = keyName(get(node, "property"), get(node, "computed") === true)
		return name && TIMERS.has(name) ? name : undefined
	}
	return undefined
}

/** @type {import("eslint").Rule.RuleModule} */
const noRawTimer = {
	meta: {
		type: "problem",
		docs: { description: "Product code uses the named timing helpers, not raw timers" },
		messages: { raw: RAW_MESSAGE },
		schema: [],
	},
	create(context) {
		/** @type {unknown[]} */
		const members = []
		/** @type {unknown[]} */
		const declarators = []
		/** @param {unknown} node @param {string} name */
		const report = (node, name) =>
			context.report({
				node: /** @type {import("eslint").Rule.Node} */ (node),
				messageId: "raw",
				data: { name },
			})
		return {
			// `import { setTimeout } from "node:timers"`, `import "timers/promises"`
			"ImportDeclaration"(node) {
				const source = String(node.source.value)
				if (TIMER_MODULES.has(source)) report(node, source)
			},
			"MemberExpression"(node) {
				members.push(node)
			},
			"VariableDeclarator"(node) {
				declarators.push(node)
			},
			"Program:exit"() {
				const globals = globalReferences(context)
				// `setTimeout(...)`, `const t = setTimeout`
				for (const identifier of globals) {
					const name = String(get(identifier, "name"))
					if (TIMERS.has(name)) report(identifier, name)
				}
				// `window.setTimeout`, `globalThis["setInterval"]`
				for (const node of members) {
					const name = timerName(node, globals)
					if (name) report(node, name)
				}
				// `const { setTimeout: later } = window`
				for (const node of declarators) {
					if (!globals.has(get(node, "init"))) continue
					const pattern = get(node, "id")
					if (get(pattern, "type") !== "ObjectPattern") continue
					const properties = get(pattern, "properties")
					if (!Array.isArray(properties)) continue
					for (const property of properties) {
						if (get(property, "type") !== "Property") continue
						const name = keyName(get(property, "key"), get(property, "computed") === true)
						if (name && TIMERS.has(name)) report(property, name)
					}
				}
			},
		}
	},
}

/**
 * True for a delay the browser treats as zero: `0`, `-0`, `"0"`, `null`,
 * `undefined`.
 * @param {unknown} node
 * @returns {boolean}
 */
function isZero(node) {
	const type = get(node, "type")
	if (type === "Literal") {
		const value = get(node, "value")
		return value === 0 || value === null || value === "0"
	}
	if (type === "Identifier") return get(node, "name") === "undefined"
	if (type === "UnaryExpression" && ["-", "+"].includes(String(get(node, "operator")))) {
		return isZero(get(node, "argument"))
	}
	return false
}

/** @type {import("eslint").Rule.RuleModule} */
const noZeroDelay = {
	meta: {
		type: "problem",
		docs: { description: "A zero-delay timer hides an ordering bug" },
		messages: { zero: ZERO_MESSAGE },
		schema: [],
	},
	create(context) {
		/** @type {import("eslint").Rule.Node[]} */
		const calls = []
		return {
			"CallExpression"(node) {
				calls.push(node)
			},
			// Resolved at the end, once the scope knows which names are globals.
			"Program:exit"() {
				const globals = globalReferences(context)
				for (const node of calls) {
					if (node.type !== "CallExpression") continue
					const name = timerName(node.callee, globals)
					if (!name || !DELAYED.has(name)) continue
					// `setTimeout(...args)`: the delay is not known statically.
					if (node.arguments.some(argument => argument.type === "SpreadElement")) continue
					const ms = node.arguments[1]
					if (ms === undefined || isZero(ms)) context.report({ node, messageId: "zero" })
				}
			},
		}
	},
}

export const timersPlugin = {
	meta: { name: "timers" },
	rules: { "no-raw-timer": noRawTimer, "no-zero-delay": noZeroDelay },
}

/**
 * For the web preset (globs relative to apps/web). Test files may drive timers
 * directly; product code goes through the helpers.
 * @type {import("eslint").Linter.Config[]}
 */
export const timerRules = [
	{
		files: ["features/**/*.{js,mjs,jsx,ts,tsx}", "app/**/*.{js,mjs,jsx,ts,tsx}"],
		ignores: ["**/*.test.{ts,tsx}"],
		plugins: { timers: timersPlugin },
		rules: { "timers/no-raw-timer": "error" },
	},
	{
		files: ["**/*.{js,mjs,jsx,ts,tsx}"],
		plugins: { timers: timersPlugin },
		rules: { "timers/no-zero-delay": "error" },
	},
]
