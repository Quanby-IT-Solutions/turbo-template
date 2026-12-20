/**
 * Backend env reads go through the validated config, as the web app's
 * `restrictEnvAccess` does for `~/env`.
 *
 * `process.env` is an error in apps/backend `src/**`, with a message naming
 * `@/config/env.config`. The exceptions are listed here:
 * - `src/config/env.config.ts`: it is the validated config.
 * - `src/config/boot-env.ts`: the raw early-boot snapshot for `instrument.ts`
 *   and `telemetry.ts`, which must run before config loads. It returns only
 *   keys the main schema also validates (checked by `boot-env.spec.ts`).
 * - Spec files: tests set `process.env` to exercise the validation itself.
 *
 * Also banned: `globalThis.process`, and importing `env` from `node:process`
 * (merged into the preset's `no-restricted-imports`). Deliberate evasion
 * (`Reflect.get(process, "env")`, `const p = process; p.env`) is not chased.
 * The preset ignores `**\/*.config.*`, so a structural test
 * (`env-access.test.mjs`, using `processEnvReads`) scans those files too.
 */

const MESSAGE =
	'Read env through the validated config: `import { env } from "@/config/env.config"`. Code that runs before config loads (Sentry, OpenTelemetry) uses `readBootEnv()` from `@/config/boot-env`.'

/**
 * `no-restricted-imports` paths that ban importing `env` from Node's process
 * module (`import { env } from "node:process"`, or a namespace import). Merged
 * into the Nest preset's existing paths by `withProcessEnvImportBan`, because a
 * second block setting `no-restricted-imports` would replace them.
 */
export const PROCESS_ENV_IMPORT_PATHS = ["node:process", "process"].map(name => ({
	name,
	importNames: ["env"],
	message: MESSAGE,
}))

/**
 * Adds the process-env import ban to an existing `no-restricted-imports` entry.
 * @param {unknown} entry `["error", { paths: [...] }]`
 * @returns {import("eslint").Linter.RuleEntry}
 */
export function withProcessEnvImportBan(entry) {
	if (!Array.isArray(entry)) throw new TypeError("expected a no-restricted-imports entry")
	/** @type {unknown[]} */
	const parts = entry
	const level = parts[0]
	if (level !== "error" && level !== "warn") throw new TypeError("expected an error or warn level")
	/** @type {unknown} */
	const options = parts[1]
	/** @type {Record<string, unknown>} */
	const base = typeof options === "object" && options !== null ? { ...options } : {}
	/** @type {unknown} */
	const paths = base.paths
	/** @type {unknown[]} */
	const existing = Array.isArray(paths) ? paths : []
	return [level, { ...base, paths: [...existing, ...PROCESS_ENV_IMPORT_PATHS] }]
}

/**
 * @param {unknown} node
 * @param {string} key
 * @returns {unknown}
 */
const get = (node, key) => /** @type {unknown} */ (Reflect.get(Object(node), key))

/** `env` as a key: `.env`, `["env"]`, `` [`env`] ``. */
function isEnvKey(/** @type {unknown} */ key, /** @type {boolean} */ computed) {
	const type = get(key, "type")
	if (type === "Identifier") return !computed && get(key, "name") === "env"
	if (type === "Literal") return get(key, "value") === "env"
	if (type === "TemplateLiteral") {
		const quasis = get(key, "quasis")
		const expressions = get(key, "expressions")
		return (
			Array.isArray(expressions) &&
			expressions.length === 0 &&
			Array.isArray(quasis) &&
			get(get(quasis[0], "value"), "cooked") === "env"
		)
	}
	return false
}

/** `process` or `globalThis.process`. */
function isProcess(/** @type {unknown} */ node) {
	if (get(node, "type") === "Identifier") return get(node, "name") === "process"
	return (
		get(node, "type") === "MemberExpression" &&
		get(get(node, "object"), "name") === "globalThis" &&
		isEnvLikeName(get(node, "property"), "process", get(node, "computed") === true)
	)
}

/** @param {unknown} key @param {string} name @param {boolean} computed */
function isEnvLikeName(key, name, computed) {
	if (get(key, "type") === "Identifier") return !computed && get(key, "name") === name
	return get(key, "type") === "Literal" && get(key, "value") === name
}

/** An object pattern that pulls out `env`. */
function patternTakesEnv(/** @type {unknown} */ pattern) {
	if (get(pattern, "type") !== "ObjectPattern") return false
	const properties = get(pattern, "properties")
	return (
		Array.isArray(properties) &&
		properties.some(
			property =>
				get(property, "type") === "Property" &&
				isEnvKey(get(property, "key"), get(property, "computed") === true)
		)
	)
}

/**
 * Lines that read `process.env`, in any of the forms the lint rule covers,
 * plus `globalThis.process.env` and imports of `env` from `node:process`.
 * The structural test runs this over files the preset's lint ignores.
 * @param {unknown} program an ESTree Program parsed with `loc: true`
 * @returns {number[]}
 */
export function processEnvReads(program) {
	/** @type {number[]} */
	const lines = []
	/** @param {unknown} node */
	const line = node => Number(get(get(get(node, "loc"), "start"), "line"))
	/** @param {unknown} node */
	const visit = node => {
		if (typeof node !== "object" || node === null) return
		const type = get(node, "type")
		if (
			type === "MemberExpression" &&
			isProcess(get(node, "object")) &&
			isEnvKey(get(node, "property"), get(node, "computed") === true)
		) {
			lines.push(line(node))
		}
		if (
			type === "VariableDeclarator" &&
			isProcess(get(node, "init")) &&
			patternTakesEnv(get(node, "id"))
		) {
			lines.push(line(node))
		}
		if (
			type === "AssignmentExpression" &&
			isProcess(get(node, "right")) &&
			patternTakesEnv(get(node, "left"))
		) {
			lines.push(line(node))
		}
		if (
			type === "ImportDeclaration" &&
			["node:process", "process"].includes(String(get(get(node, "source"), "value")))
		) {
			const specifiers = get(node, "specifiers")
			const takesEnv =
				Array.isArray(specifiers) &&
				specifiers.some(
					specifier =>
						get(specifier, "type") === "ImportNamespaceSpecifier" ||
						(get(specifier, "type") === "ImportSpecifier" &&
							isEnvLikeName(get(specifier, "imported"), "env", false))
				)
			if (takesEnv) lines.push(line(node))
		}
		for (const [key, value] of Object.entries(node)) {
			if (key === "parent" || key === "loc" || key === "range") continue
			if (Array.isArray(value)) value.forEach(visit)
			else visit(value)
		}
	}
	visit(program)
	return lines
}

export const BACKEND_ENV_EXCEPTIONS = [
	"src/config/env.config.ts",
	"src/config/boot-env.ts",
	"**/*.spec.ts",
	"**/*.e2e-spec.ts",
]

/**
 * For the backend preset (globs relative to apps/backend). `no-restricted-properties`
 * also catches `const { env } = process` and `process["env"]`; no other block
 * in the Nest preset sets this rule, so its options are not replaced.
 * @type {import("eslint").Linter.Config}
 */
export const backendEnvAccess = {
	files: ["src/**/*.ts"],
	ignores: BACKEND_ENV_EXCEPTIONS,
	rules: {
		"no-restricted-properties": [
			"error",
			{ object: "process", property: "env", message: MESSAGE },
			{ object: "globalThis", property: "process", message: MESSAGE },
		],
	},
}
