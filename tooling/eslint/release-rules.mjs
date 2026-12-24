#!/usr/bin/env node
/**
 * What the presets were at their last release, in `released-rules.json`. A
 * change needs a new version, or the publish step would skip it, and one that
 * makes lint fail on something new needs a major version. `--write` refuses
 * otherwise.
 *
 *   node tooling/eslint/release-rules.mjs --write
 */
import { createHash } from "node:crypto"
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import * as path from "node:path"
import { ESLint } from "eslint"
import { format } from "prettier"

import prettierConfig from "@quanby-it-solutions/prettier-config"

import { apiConfig } from "./nest.mjs"
import { appConfig, restrictEnvAccess } from "./next.mjs"
import { packageConfig } from "./pkg.mjs"
import { PROJECT_ROOT } from "./project-root.mjs"

/**
 * @typedef {Record<string, Record<string, string[]>>} PresetRules preset → rule → its distinct options
 * @typedef {{ eslint: string, prettier: string, typescript: string }} Versions
 * @typedef {{ versions: Versions, presets: PresetRules, prettier: unknown, typescript: Record<string, unknown> }} Release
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
			"a.mjs",
			"env.ts",
			"next-env.d.ts",
			"a.config.ts",
			"core/components/ui/a.tsx",
			"core/lib/logger.ts",
			"core/lib/timing/a.ts",
		],
	},
	nest: {
		workspace: "apps/backend",
		config: apiConfig,
		files: [
			"src/a.ts",
			"src/a.spec.ts",
			"src/modules/v1/a/a.controller.ts",
			"test/a.e2e-spec.ts",
			"a.mjs",
			"a.config.ts",
		],
	},
	pkg: {
		workspace: "packages/contracts",
		config: packageConfig,
		files: ["src/a.ts", "src/a.test.ts", "src/seed.ts", "src/logger.ts", "a.mjs", "a.config.ts"],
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
				// Lint runs with --max-warnings 0, so a warning fails a build like an error.
				if (level === 0 || level === "off") continue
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

/** Plugins are absolute paths on this machine; the release records their names. */
function prettierOptions() {
	const config = /** @type {{ plugins?: string[] }} */ (prettierConfig)
	const plugins = (config.plugins ?? []).map(
		url => /.*node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(url)?.[1] ?? url
	)
	return /** @type {unknown} */ (JSON.parse(JSON.stringify({ ...config, plugins })))
}

/** The TypeScript presets have comments, so each file is recorded as a digest. */
function typescriptFiles() {
	const folder = path.join(import.meta.dirname, "../typescript")
	return Object.fromEntries(
		readdirSync(folder)
			.filter(file => file.endsWith(".json") && file !== "package.json")
			.sort()
			.map(file => [
				file,
				createHash("sha256")
					.update(readFileSync(path.join(folder, file)))
					.digest("hex"),
			])
	)
}

/** @returns {Promise<Release>} */
export async function currentRelease() {
	const version = (/** @type {string} */ folder) =>
		/** @type {{ version: string }} */ (readJson(`../${folder}/package.json`)).version
	return {
		versions: {
			eslint: version("eslint"),
			prettier: version("prettier"),
			typescript: version("typescript"),
		},
		presets: await currentRules(),
		prettier: prettierOptions(),
		typescript: typescriptFiles(),
	}
}

const parts = (/** @type {string} */ version) => version.split(".").map(Number)

function isNewer(/** @type {string} */ version, /** @type {string} */ than) {
	const [a, b] = [parts(version), parts(than)]
	const at = a.findIndex((part, i) => part !== b[i])
	return at !== -1 && (a[at] ?? 0) > (b[at] ?? 0)
}

/**
 * @param {Release} released
 * @param {Release} current
 * @returns {Release}
 */
export function nextRelease(released, current) {
	const added = newErrors(current.presets, released.presets)
	const { eslint } = current.versions
	if (added.length && (parts(eslint)[0] ?? 0) <= (parts(released.versions.eslint)[0] ?? 0)) {
		throw new Error(
			`Lint fails on something new, so ${eslint} must be a major version above ${released.versions.eslint}:\n${added.join("\n")}`
		)
	}
	for (const [folder, changed] of /** @type {const} */ ([
		["eslint", [current.presets, released.presets]],
		["prettier", [current.prettier, released.prettier]],
		["typescript", [current.typescript, released.typescript]],
	])) {
		const [now, then] = changed
		const same = JSON.stringify(now) === JSON.stringify(then)
		if (!same && !isNewer(current.versions[folder], released.versions[folder])) {
			throw new Error(
				`The ${folder} preset changed, so its version must be above ${released.versions[folder]}`
			)
		}
	}
	return current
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

/**
 * The last recorded release, or nothing before the first one. Read directly, so
 * the file cannot change between a check and its use.
 * @returns {Release | undefined}
 */
function readRecorded() {
	try {
		return /** @type {Release} */ (readJson("released-rules.json"))
	} catch (error) {
		if (/** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT") return undefined
		throw error
	}
}

async function write() {
	const file = path.join(import.meta.dirname, "released-rules.json")
	const current = await currentRelease()
	const recorded = readRecorded()
	const release = recorded ? nextRelease(recorded, current) : current
	// Formatted as the preset formats JSON, so `pnpm format` accepts the file.
	const options = /** @type {import("prettier").Options} */ (prettierConfig)
	writeFileSync(file, await format(JSON.stringify(release), { ...options, parser: "json" }))
}

if (process.argv[1] === import.meta.filename && process.argv.includes("--write")) await write()
