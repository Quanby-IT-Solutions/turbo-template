/**
 * Effects belong to the framework layer, not to product code.
 *
 * `effects/no-effect-outside-core` errors on `useEffect`, `useLayoutEffect` and
 * `useInsertionEffect` in apps/web `features/` and `app/`. `core/hooks/`,
 * vendored shadcn in `core/components/ui/` and `services/` may still use them:
 * that is where named hooks such as `useSubscription` live.
 *
 * A plugin rule rather than `no-restricted-imports`: that rule's options are
 * owned by `restrictEnvAccess` in the web config, and a second block setting
 * it would replace them.
 */

const MESSAGE =
	"`{{name}}` is not allowed in feature code. Use TanStack Query for data, an event handler for user actions, derived state for computed values, or a named hook in `core/hooks/` (e.g. `useSubscription`) for a real subscription. See https://react.dev/learn/you-might-not-need-an-effect."

const EFFECT_HOOKS = new Set(["useEffect", "useLayoutEffect", "useInsertionEffect"])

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

/** @type {import("eslint").Rule.RuleModule} */
const noEffectOutsideCore = {
	meta: {
		type: "problem",
		docs: { description: "Effects live in core hooks, not in feature code" },
		messages: { effect: MESSAGE },
		schema: [],
	},
	create(context) {
		/** Local names bound to `import React from "react"` or `import * as React`. */
		const reactNamespaces = new Set()
		/** @param {unknown} node @param {string} name */
		const report = (node, name) =>
			context.report({
				node: /** @type {import("eslint").Rule.Node} */ (node),
				messageId: "effect",
				data: { name },
			})
		return {
			// Any import of an effect hook, from any module: re-exporting one from a
			// shared file does not launder it. `import { default as R } from "react"`
			// counts as a namespace.
			ImportDeclaration(node) {
				const fromReact = node.source.value === "react"
				for (const specifier of node.specifiers) {
					if (specifier.type !== "ImportSpecifier") {
						if (fromReact) reactNamespaces.add(specifier.local.name)
						continue
					}
					const name = keyName(specifier.imported, false) ?? keyName(specifier.imported, true)
					if (fromReact && name === "default") reactNamespaces.add(specifier.local.name)
					else if (name && EFFECT_HOOKS.has(name)) report(specifier, name)
				}
			},
			// `export { useEffect } from "..."`, `export * from "react"`
			ExportNamedDeclaration(node) {
				if (!node.source) return
				for (const specifier of node.specifiers) {
					const name = keyName(specifier.local, false) ?? keyName(specifier.local, true)
					if (name && EFFECT_HOOKS.has(name)) report(specifier, name)
				}
			},
			ExportAllDeclaration(node) {
				if (node.source.value === "react") report(node, "useEffect")
			},
			// `React.useEffect(...)`, `React["useEffect"]`
			MemberExpression(node) {
				if (!reactNamespaces.has(get(node.object, "name"))) return
				const name = keyName(node.property, node.computed)
				if (name && EFFECT_HOOKS.has(name)) report(node, name)
			},
			// `const { useEffect } = React`
			VariableDeclarator(node) {
				if (!reactNamespaces.has(get(node.init, "name"))) return
				if (node.id.type !== "ObjectPattern") return
				for (const property of node.id.properties) {
					if (property.type !== "Property") continue
					const name = keyName(property.key, property.computed)
					if (name && EFFECT_HOOKS.has(name)) report(property, name)
				}
			},
		}
	},
}

export const effectsPlugin = {
	meta: { name: "effects" },
	rules: { "no-effect-outside-core": noEffectOutsideCore },
}

/**
 * For the web preset (globs relative to apps/web).
 * @type {import("eslint").Linter.Config}
 */
export const effectsOutsideCoreBan = {
	files: ["features/**/*.{js,mjs,jsx,ts,tsx}", "app/**/*.{js,mjs,jsx,ts,tsx}"],
	plugins: { effects: effectsPlugin },
	rules: { "effects/no-effect-outside-core": "error" },
}
