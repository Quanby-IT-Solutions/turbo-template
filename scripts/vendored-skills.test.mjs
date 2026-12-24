import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"
import { fileURLToPath } from "node:url"

/**
 * Vendored skills are third-party instructions and scripts that agents run.
 * They change only through a reviewed update, which rewrites
 * vendored-skills.json: see docs/agent-skill-sources.md.
 */
const skillsDir = fileURLToPath(new URL("../.ruler/skills/", import.meta.url))
const root = fileURLToPath(new URL("../", import.meta.url))
const read = file => readFileSync(join(root, file), "utf8")
const pinned = JSON.parse(read("scripts/vendored-skills.json"))

function hashes(skill) {
	const dir = join(skillsDir, skill)
	return Object.fromEntries(
		readdirSync(dir, { recursive: true, withFileTypes: true })
			.filter(entry => entry.isFile())
			.map(entry =>
				join(entry.parentPath, entry.name)
					.slice(dir.length + 1)
					.replaceAll("\\", "/")
			)
			// Ours, and Python's cache.
			.filter(file => file !== "SOURCE.md" && !file.includes("__pycache__"))
			.sort()
			.map(file => [
				file,
				createHash("sha256")
					.update(readFileSync(join(dir, file)))
					.digest("hex"),
			])
	)
}

describe("vendored skills", () => {
	for (const [skill, source] of Object.entries(pinned)) {
		it(`${skill} matches its reviewed files`, () => {
			assert.deepEqual(hashes(skill), source.files)
		})
		it(`${skill} records the pinned revision`, () => {
			assert.ok(read(`.ruler/skills/${skill}/SOURCE.md`).includes(source.revision))
			assert.ok(read("docs/agent-skill-sources.md").includes(source.revision))
		})
	}

	it("no vendored skill approves its own shell commands", () => {
		for (const skill of Object.keys(pinned)) {
			assert.doesNotMatch(read(`.ruler/skills/${skill}/SKILL.md`), /^allowed-tools:/m)
		}
	})

	it("a skill only a person may start stays that way", () => {
		// Upstream's setting. Without it an agent could start the review by itself.
		const [, frontmatter] = read(".ruler/skills/review-animations/SKILL.md").split(/^---$/m)
		assert.match(frontmatter, /^disable-model-invocation: true$/m)
	})

	it("the motion and Flutter skills hold text only", () => {
		const textOnly = Object.entries(pinned).filter(([, { repository }]) =>
			["greensock/gsap-skills", "emilkowalski/skills", "flutter/agent-plugins"].includes(repository)
		)
		assert.equal(textOnly.length, 17)
		for (const [skill, { files }] of textOnly) {
			for (const file of Object.keys(files)) assert.match(file, /^LICENSE$|\.md$/, skill)
		}
	})

	it("the Impeccable launcher is executable", { skip: process.platform === "win32" }, () => {
		assert.ok(statSync(join(skillsDir, "impeccable/scripts/impeccable")).mode & 0o100)
	})

	it("Impeccable stays quiet: no telemetry, update checks or hooks", () => {
		const config = JSON.parse(read(".impeccable/config.json"))
		assert.equal(config.telemetry, false)
		assert.equal(config.updateCheck, false)
		assert.equal(config.hook.enabled, false)
	})

	it("the Playwright CLI and its skill are the same version", () => {
		const { devDependencies } = JSON.parse(read("packages/e2e-web/package.json"))
		assert.ok(
			read(".ruler/skills/playwright-cli/SOURCE.md").includes(
				`v${devDependencies["@playwright/cli"]}`
			)
		)
	})
})

it("every skill has its own name", () => {
	const names = readdirSync(skillsDir, { withFileTypes: true })
		.filter(entry => entry.isDirectory())
		.map(entry => /^name: *(.+)$/m.exec(read(`.ruler/skills/${entry.name}/SKILL.md`))?.[1])
	assert.ok(names.every(Boolean))
	assert.equal(new Set(names).size, names.length)
})
