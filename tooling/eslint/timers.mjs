/**
 * Timers spread by copy-paste: one deferral that "fixed" a flicker becomes a
 * hundred. Two rules keep them named and tested.
 *
 * - `timers/no-raw-timer`: `setTimeout`, `setInterval`, `requestAnimationFrame`
 *   and `requestIdleCallback` are errors in apps/web `features/` and `app/`.
 *   Use the helpers in `core/lib/timing/`, which own their cleanup.
 * - `timers/no-zero-delay`: `setTimeout(fn)` / `setTimeout(fn, 0)` (and a zero
 *   `setInterval`) are errors everywhere in apps/web, core included. A zero
 *   delay hides an ordering bug; fix the order at its source.
 */

const RAW_MESSAGE =
	"Raw `{{name}}` in product code. Use the named, tested helpers in `@/core/lib/timing/`: `delay()` (abortable), `useTimeout()` (cleans up on unmount), `withTimeout()` (aborts a fetch) or `repeatEvery()`."

const ZERO_MESSAGE =
	"A zero-delay timer hides an ordering bug: it only works because something else happens to finish first. Fix the ordering at its source (await it, use the right lifecycle, or pass a callback) instead of deferring."

const TIMERS = new Set([
	"setTimeout",
	"setInterval",
	"requestAnimationFrame",
	"requestIdleCallback",
])
const DELAYED = new Set(["setTimeout", "setInterval"])
const GLOBAL_OBJECTS = new Set(["window", "globalThis", "self"])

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

/** @param {unknown} node */
const isGlobalObject = node => {
	const name = get(node, "name")
	return get(node, "type") === "Identifier" && typeof name === "string" && GLOBAL_OBJECTS.has(name)
}

/**
 * Names of the globals that no local binding shadows, used in this file.
 * @param {import("eslint").Rule.RuleContext} context
 * @param {Parameters<import("eslint").SourceCode["getScope"]>[0]} program
 * @returns {Set<unknown>} identifier nodes that refer to a global timer
 */
function globalTimerReferences(context, program) {
	const found = new Set()
	for (const reference of context.sourceCode.getScope(program).through) {
		if (!TIMERS.has(reference.identifier.name)) continue
		if (get(get(reference.identifier, "parent"), "type") === "TSTypeQuery") continue
		found.add(reference.identifier)
	}
	return found
}

/**
 * The global timer a callee refers to: `setTimeout` (unshadowed) or
 * `window.setTimeout` / `globalThis["setTimeout"]`.
 * @param {unknown} callee
 * @param {Set<unknown>} globals
 * @returns {string | undefined}
 */
function timerName(callee, globals) {
	if (get(callee, "type") === "Identifier" && globals.has(callee)) {
		const name = get(callee, "name")
		return typeof name === "string" ? name : undefined
	}
	if (get(callee, "type") === "MemberExpression" && isGlobalObject(get(callee, "object"))) {
		const name = keyName(get(callee, "property"), get(callee, "computed") === true)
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
		/** @param {unknown} node @param {string} name */
		const report = (node, name) =>
			context.report({
				node: /** @type {import("eslint").Rule.Node} */ (node),
				messageId: "raw",
				data: { name },
			})
		return {
			// `setTimeout(...)`, `const t = setTimeout`: any reference to the global.
			"Program:exit"(node) {
				for (const identifier of globalTimerReferences(context, node)) {
					report(identifier, String(get(identifier, "name")))
				}
			},
			// `window.setTimeout`, `globalThis["setInterval"]`
			"MemberExpression"(node) {
				if (!isGlobalObject(node.object)) return
				const name = keyName(node.property, node.computed)
				if (name && TIMERS.has(name)) report(node, name)
			},
			// `const { setTimeout: later } = window`
			"VariableDeclarator"(node) {
				if (!isGlobalObject(node.init) || node.id.type !== "ObjectPattern") return
				for (const property of node.id.properties) {
					if (property.type !== "Property") continue
					const name = keyName(property.key, property.computed)
					if (name && TIMERS.has(name)) report(property, name)
				}
			},
		}
	},
}

/**
 * True for `0`, `-0` and `0.0`.
 * @param {unknown} node
 */
function isZero(node) {
	if (get(node, "type") === "Literal") return get(node, "value") === 0
	if (
		get(node, "type") === "UnaryExpression" &&
		["-", "+"].includes(String(get(node, "operator")))
	) {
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
			"Program:exit"(program) {
				const globals = globalTimerReferences(context, program)
				for (const node of calls) {
					if (node.type !== "CallExpression") continue
					const name = timerName(node.callee, globals)
					if (!name || !DELAYED.has(name)) continue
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
 * directly; product code goes through `core/lib/timing/`.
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
