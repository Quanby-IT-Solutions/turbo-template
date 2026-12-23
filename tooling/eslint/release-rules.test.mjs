import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import * as path from "node:path"
import { describe, it } from "node:test"

import { currentRules, newErrors, nextRelease, readJson } from "./release-rules.mjs"

const manifest = /** @type {{ version: string }} */ (readJson("package.json"))
const released = /** @type {import("./release-rules.mjs").Release} */ (
	readJson("released-rules.json")
)

const rules = { nest: { "a": ["[]"], "no-restricted-syntax": ['["x"]'] } }

void describe("what counts as a new error", () => {
	void it("is a rule, or a restriction inside a rule, that was not an error before", () => {
		assert.deepEqual(newErrors(rules, rules), [])
		assert.deepEqual(newErrors({ nest: { ...rules.nest, b: ["[]"] } }, rules), ["nest: b"])
		assert.deepEqual(
			newErrors({ nest: { ...rules.nest, "no-restricted-syntax": ['["x","y"]'] } }, rules),
			["nest: no-restricted-syntax"]
		)
	})

	void it("is not a rule that was removed", () => {
		assert.deepEqual(newErrors({ nest: { a: ["[]"] } }, rules), [])
	})
})

void describe("the next release", () => {
	const previous = { version: "1.2.0", presets: rules }
	const added = { nest: { ...rules.nest, b: ["[]"] } }

	void it("needs a major version to add an error", () => {
		assert.throws(() => nextRelease(previous, added, "1.3.0"), /major version.*nest: b/s)
		assert.equal(nextRelease(previous, added, "2.0.0").version, "2.0.0")
	})

	void it("may be a minor version when it adds none", () => {
		assert.equal(nextRelease(previous, rules, "1.3.0").version, "1.3.0")
	})
})

void describe("the recorded release", () => {
	void it("matches the presets and the version being published", async () => {
		assert.equal(
			released.version,
			manifest.version,
			"run: node tooling/eslint/release-rules.mjs --write"
		)
		assert.deepEqual(
			await currentRules(),
			released.presets,
			"the presets changed: bump the version and add a changelog entry, then run node tooling/eslint/release-rules.mjs --write"
		)
	})

	void it("has a changelog entry", () => {
		const readme = readFileSync(path.join(import.meta.dirname, "README.md"), "utf8")
		assert.ok(readme.includes(`### ${manifest.version}`))
	})
})
