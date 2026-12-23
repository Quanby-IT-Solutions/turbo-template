/**
 * The web image starts from a clean checkout with `dist/` ignored, so a package
 * the app imports at run time has to be built inside the Dockerfile.
 */
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"
import { fileURLToPath } from "node:url"

const root = join(fileURLToPath(import.meta.url), "../..")
const read = (/** @type {string} */ path) => readFileSync(join(root, path), "utf8")

/**
 * Any import of a workspace package, type-only ones included: `next build`
 * type-checks, and the types come from `dist/` too.
 */
const IMPORT = /(?:\bfrom\s+|\bimport\s*\(?\s*)["'](@repo\/[^"'/]+)/g

/** @param {string} name */
const manifestOf = name => JSON.parse(read(`packages/${name.slice("@repo/".length)}/package.json`))

function importedByWeb() {
	const files = execFileSync("git", ["ls-files", "-z", "apps/web/*.ts", "apps/web/*.tsx"], {
		cwd: root,
		encoding: "utf8",
	})
		.split("\0")
		.filter(file => file && !/\.test\.|\/test\//.test(file))
	return files.flatMap(file => [...read(file).matchAll(IMPORT)].map(m => m[1] ?? ""))
}

/** Whether the package is consumed from its build output. @param {string} name */
function shipsFromDist(name) {
	const manifest = manifestOf(name)
	return JSON.stringify(manifest.exports ?? manifest.main ?? "").includes("./dist/")
}

/**
 * The built packages the web app needs, each after the ones it depends on.
 *
 * @param {string[]} names
 * @param {Set<string>} [seen]
 * @returns {string[]}
 */
function buildOrder(names, seen = new Set()) {
	return names.flatMap(name => {
		if (seen.has(name) || !shipsFromDist(name)) return []
		seen.add(name)
		const own = Object.keys(manifestOf(name).dependencies ?? {})
		return [...buildOrder(own.filter(dep => dep.startsWith("@repo/")).sort(), seen), name]
	})
}

describe("the web image", () => {
	const needed = buildOrder([...new Set(importedByWeb())].sort())
	const commands = read("apps/web/Dockerfile")
		.split("\n")
		.filter(line => !line.trim().startsWith("#"))
		.join("\n")

	it("builds every package the app needs, dependencies first", () => {
		assert.ok(needed.includes("@repo/contracts"), "the scan found no contracts import")
		const at = (/** @type {string} */ name) => commands.indexOf(`pnpm --filter ${name} build`)
		assert.deepEqual(
			needed.filter(name => at(name) === -1),
			[]
		)
		// Only real dependencies have an order; unrelated packages may be built in any.
		const early = needed.flatMap(name =>
			Object.keys(manifestOf(name).dependencies ?? {}).filter(
				dep => needed.includes(dep) && at(dep) > at(name)
			)
		)
		assert.deepEqual(early, [], "built after a package that depends on it")
	})

	// `turbo prune` drops an undeclared package, and pnpm exits 0 on a filter that matches nothing.
	it("imports only packages the app declares", () => {
		const declared = JSON.parse(read("apps/web/package.json"))
		const all = { ...declared.dependencies, ...declared.devDependencies }
		assert.deepEqual(
			needed.filter(name => !(name in all) && importedByWeb().includes(name)),
			[]
		)
	})
})
