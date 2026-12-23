#!/usr/bin/env node
/**
 * The error-level rules of each preset as last released, in
 * `released-rules.json`. A change that makes something new an error breaks a
 * downstream lint run, so it needs a major version; `--write` refuses otherwise.
 *
 *   node tooling/eslint/release-rules.mjs --write
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import * as path from "node:path"
import { ESLint } from "eslint"

import { apiConfig } from "./nest.mjs"
import { appConfig, restrictEnvAccess } from "./next.mjs"
import { packageConfig } from "./pkg.mjs"
import { PROJECT_ROOT } from "./project-root.mjs"

/**
 * @typedef {Record<string, Record<string, string[]>>} PresetRules preset → rule → its distinct options
 * @typedef {{ version: string, presets: PresetRules }} Release
 */

/** One path for each kind of file the presets treat differently. */
const PRESETS = {
	next: {
		workspace: "apps/web",
		config: [...appConfig, ...restrictEnvAccess],
		files: [
			"app/page.tsx",
			"app/api/route.ts",
			"features/a/components/b.tsx",
			"core/lib/a.ts",
			"core/hooks/a.ts",
			"services/a/b.ts",
			"a.test.tsx",
		],
	},
	nest: {
		workspace: "apps/backend",
		config: apiConfig,
		files: ["src/a.ts", "src/a.spec.ts", "src/modules/v1/a/a.controller.ts", "test/a.e2e-spec.ts"],
	},
	pkg: {
		workspace: "packages/contracts",
		config: packageConfig,
		files: ["src/a.ts", "src/a.test.ts"],
	},
}

/** @returns {Promise<PresetRules>} */
export async function currentRules() {
	/** @type {PresetRules} */
	const presets = {}
	for (const [name, { workspace, config, files }] of Object.entries(PRESETS)) {
		const cwd = path.join(PROJECT_ROOT, workspace)
		const eslint = new ESLint({ cwd, overrideConfigFile: true, overrideConfig: config })
		/** @type {Map<string, Set<string>>} */
		const found = new Map()
		for (const file of files) {
			/** @type {unknown} */
			const raw = await eslint.calculateConfigForFile(path.join(cwd, file))
			const resolved = /** @type {{ rules?: Record<string, unknown[]> } | undefined} */ (raw)
			for (const [rule, [level, ...options]] of Object.entries(resolved?.rules ?? {})) {
				if (level !== 2 && level !== "error") continue
				const seen = found.get(rule) ?? new Set()
				found.set(rule, seen.add(JSON.stringify(options)))
			}
		}
		presets[name] = Object.fromEntries(
			[...found]
				.sort(([a], [b]) => a.localeCompare(b))
				.map(([rule, set]) => [rule, [...set].sort()])
		)
	}
	return presets
}

/** @param {PresetRules} current @param {PresetRules} released */
export function newErrors(current, released) {
	return Object.entries(current).flatMap(([preset, rules]) =>
		Object.entries(rules)
			.filter(([rule, options]) =>
				options.some(option => !released[preset]?.[rule]?.includes(option))
			)
			.map(([rule]) => `${preset}: ${rule}`)
	)
}

const major = (/** @type {string} */ version) => Number(version.split(".")[0])

/**
 * @param {Release} released
 * @param {PresetRules} current
 * @param {string} version
 * @returns {Release}
 */
export function nextRelease(released, current, version) {
	const added = newErrors(current, released.presets)
	if (added.length && major(version) <= major(released.version)) {
		throw new Error(
			`These are new errors, so ${version} must be a major version above ${released.version}:\n${added.join("\n")}`
		)
	}
	return { version, presets: current }
}

/**
 * @param {string} name a file beside this one
 * @returns {unknown}
 */
export function readJson(name) {
	/** @type {unknown} */
	const data = JSON.parse(readFileSync(path.join(import.meta.dirname, name), "utf8"))
	return data
}

async function write() {
	const file = path.join(import.meta.dirname, "released-rules.json")
	const { version } = /** @type {{ version: string }} */ (readJson("package.json"))
	const current = await currentRules()
	const release = existsSync(file)
		? nextRelease(/** @type {Release} */ (readJson("released-rules.json")), current, version)
		: { version, presets: current }
	writeFileSync(file, `${JSON.stringify(release, null, "\t")}\n`)
}

if (process.argv[1] === import.meta.filename && process.argv.includes("--write")) await write()
