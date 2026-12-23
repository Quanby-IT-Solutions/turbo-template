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

/** `import x from "@repo/y"` and `export … from`, but not `import type`. */
const RUNTIME_IMPORT = /^(?:import|export)(?!\s+type\b)[^'"]*?from\s+"(@repo\/[^"/]+)/gm

function importedAtRunTime() {
	const files = execFileSync("git", ["ls-files", "-z", "apps/web/*.ts", "apps/web/*.tsx"], {
		cwd: root,
		encoding: "utf8",
	})
		.split("\0")
		.filter(file => file && !/\.test\.|\/test\//.test(file))
	const names = files.flatMap(file => [...read(file).matchAll(RUNTIME_IMPORT)].map(m => m[1]))
	return [...new Set(names)].sort()
}

/** Whether the package is consumed from its build output. @param {string} name */
function shipsFromDist(name) {
	const manifest = JSON.parse(read(`packages/${name.slice("@repo/".length)}/package.json`))
	return JSON.stringify(manifest.exports ?? manifest.main).includes("./dist/")
}

describe("the web image", () => {
	it("builds every package the app imports at run time", () => {
		const dockerfile = read("apps/web/Dockerfile")
		const needed = importedAtRunTime().filter(shipsFromDist)
		assert.ok(needed.includes("@repo/contracts"), "the scan found no contracts import")
		assert.deepEqual(
			needed.filter(name => !dockerfile.includes(`pnpm --filter ${name} build`)),
			[]
		)
	})
})
