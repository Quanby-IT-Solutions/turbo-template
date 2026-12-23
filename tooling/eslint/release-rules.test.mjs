import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import * as path from "node:path"
import { describe, it } from "node:test"

import { currentRelease, newErrors, nextRelease, readJson } from "./release-rules.mjs"

const released = /** @type {import("./release-rules.mjs").Release} */ (
	readJson("released-rules.json")
)

/** @type {import("./release-rules.mjs").PresetRules} */
const presets = { nest: { "a": ["[]"], "no-restricted-syntax": ['["x"]'] } }

void describe("what counts as a new error", () => {
	void it("is a rule, or a restriction inside a rule, that did not fail lint before", () => {
		assert.deepEqual(newErrors(presets, presets), [])
		assert.deepEqual(newErrors({ nest: { ...presets.nest, b: ["[]"] } }, presets), ["nest: b"])
		assert.deepEqual(
			newErrors({ nest: { ...presets.nest, "no-restricted-syntax": ['["x","y"]'] } }, presets),
			["nest: no-restricted-syntax"]
		)
	})

	void it("is not a rule that was removed", () => {
		assert.deepEqual(newErrors({ nest: { a: ["[]"] } }, presets), [])
	})
})

void describe("the next release", () => {
	const previous = {
		versions: { eslint: "1.2.0", prettier: "1.0.0", typescript: "1.0.0" },
		presets,
		prettier: { semi: false },
		typescript: { "pkg.json": { strict: true } },
	}
	const next =
		(
			/** @type {Partial<typeof previous>} */ change,
			/** @type {Partial<typeof previous.versions>} */ versions
		) =>
		() =>
			nextRelease(previous, {
				...previous,
				...change,
				versions: { ...previous.versions, ...versions },
			})

	void it("needs a major version of the ESLint preset to add an error", () => {
		const added = { nest: { ...presets.nest, b: ["[]"] } }
		assert.throws(next({ presets: added }, { eslint: "1.3.0" }), /major.*nest: b/s)
		assert.doesNotThrow(next({ presets: added }, { eslint: "2.0.0" }))
	})

	void it("needs a new version for any other change, or nothing would publish it", () => {
		const removed = { nest: { a: ["[]"] } }
		assert.throws(next({ presets: removed }, {}), /eslint.*1\.2\.0/s)
		assert.doesNotThrow(next({ presets: removed }, { eslint: "1.2.1" }))
		assert.throws(next({ prettier: { semi: true } }, {}), /prettier/)
		assert.throws(next({ typescript: { "pkg.json": { strict: false } } }, {}), /typescript/)
		assert.doesNotThrow(next({ prettier: { semi: true } }, { prettier: "2.0.0" }))
	})

	void it("accepts an unchanged preset at its released version", () => {
		assert.doesNotThrow(next({}, {}))
	})
})

void describe("the recorded release", () => {
	void it("matches the presets and the versions being published", async () => {
		assert.deepEqual(
			await currentRelease(),
			released,
			"the presets changed: bump the version and add a changelog entry, then run node tooling/eslint/release-rules.mjs --write"
		)
	})

	void it("has a changelog entry for each package", () => {
		for (const [folder, version] of Object.entries(released.versions)) {
			const readme = readFileSync(path.join(import.meta.dirname, "..", folder, "README.md"), "utf8")
			assert.ok(readme.includes(`### ${version}`), `${folder} ${version}`)
		}
	})

	void it("probes files the presets ignore or treat differently", () => {
		for (const rule of ["no-restricted-properties", "conventions/size-shorthand"]) {
			assert.ok(rule in (released.presets.next ?? {}), rule)
		}
	})
})

void describe("the published dependencies", () => {
	const dependenciesOf = (/** @type {string} */ folder) =>
		/** @type {{ dependencies?: Record<string, string> }} */ (readJson(`../${folder}/package.json`))
			.dependencies ?? {}

	void it("are exact, so a new plugin release cannot change what an old preset reports", () => {
		const loose = ["eslint", "prettier", "typescript"].flatMap(folder =>
			Object.entries(dependenciesOf(folder)).filter(([, range]) => !/^\d+\.\d+\.\d+$/.test(range))
		)
		assert.deepEqual(loose, [])
		// disable-comments.mjs imports the parser for one of its exports.
		assert.ok("@typescript-eslint/parser" in dependenciesOf("eslint"))
	})
})
