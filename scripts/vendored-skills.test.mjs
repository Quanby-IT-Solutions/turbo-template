import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join } from "node:path"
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

	it("the backend skills hold text only, and one plain logo", () => {
		const backend = Object.entries(pinned).filter(([, { repository }]) =>
			["supabase/agent-skills", "trailofbits/skills"].includes(repository)
		)
		assert.equal(backend.length, 2)
		for (const [skill, { files }] of backend) {
			for (const file of Object.keys(files)) {
				assert.match(file, /^LICENSE$|\.(md|yaml|svg)$/, skill)
				const path = join(skillsDir, skill, file)
				if (process.platform !== "win32") assert.equal(statSync(path).mode & 0o111, 0, file)
				if (file.endsWith(".svg")) {
					assert.doesNotMatch(readFileSync(path, "utf8"), /<script|\son\w+=|href=|<foreignObject/i)
				}
			}
		}
	})

	it("no skill contains a symbolic link", () => {
		const links = readdirSync(skillsDir, { recursive: true, withFileTypes: true })
			.filter(entry => entry.isSymbolicLink())
			.map(entry => entry.name)
		assert.deepEqual(links, [])
	})

	it("the backend skills keep their license notices", () => {
		const text = (skill, file) => read(`.ruler/skills/${skill}/${file}`)
		assert.match(text("supabase-postgres-best-practices", "LICENSE"), /MIT License[\s\S]*Supabase/)
		assert.match(text("property-based-testing", "LICENSE"), /^Attribution-ShareAlike 4\.0/)
		// Attribution, and the condition on sharing changes.
		assert.match(text("property-based-testing", "SOURCE.md"), /Trail of Bits[\s\S]*CC BY-SA 4\.0/)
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

describe("the backend skills written here", () => {
	const ours = [
		"backend-engineering-quality",
		"backend-performance",
		"backend-reliability",
		"backend-security-review",
		"backend-verification",
		"database-engineering",
	]
	const exists = skill => existsSync(join(skillsDir, skill, "SKILL.md"))
	const pages = skill =>
		readdirSync(join(skillsDir, skill), { recursive: true })
			.map(file => join(".ruler/skills", skill, String(file)))
			.filter(file => file.endsWith(".md"))

	for (const skill of ours) {
		it(`${skill} is named after its folder and says when not to load it`, () => {
			const [, frontmatter] = read(`.ruler/skills/${skill}/SKILL.md`).split(/^---$/m)
			assert.match(frontmatter, new RegExp(`^name: ${skill}$`, "m"))
			const description = /^description: (.+)$/m.exec(frontmatter)?.[1] ?? ""
			// The Agent Skills format allows 1024 characters.
			assert.ok(description.length > 100 && description.length <= 1024)
			assert.match(description, /\bNot for\b|only the normal checks/)
			assert.doesNotMatch(frontmatter, /^allowed-tools:/m)
		})

		it(`${skill} links only to pages that exist`, () => {
			for (const page of pages(skill)) {
				for (const [, target] of read(page).matchAll(/\]\((?!https?:|#)([^)#]+)[^)]*\)/g)) {
					assert.ok(existsSync(join(root, dirname(page), target)), `${page} -> ${target}`)
				}
			}
		})
	}

	it("the router names only skills that exist", () => {
		const router = read(".ruler/skills/backend-engineering-quality/SKILL.md")
		const table = router.slice(router.indexOf("## 2."), router.indexOf("## 3."))
		const named = [...table.matchAll(/`([a-z]+(?:-[a-z]+)+)`/g)].map(([, name]) => name)
		assert.ok(ours.slice(1).every(skill => named.includes(skill)))
		for (const name of named) assert.ok(exists(name), name)
	})

	it("the utilization table names only skills that exist", () => {
		const text = read(".ruler/agent-skill-utilization.md")
		const table = text.slice(text.indexOf("| Skill |"), text.indexOf("### Agents"))
		const named = table
			.split("\n")
			.filter(line => line.startsWith("| `"))
			.flatMap(line => [...line.split("|")[1].matchAll(/`([^`]+)`/g)].map(([, name]) => name))
		for (const skill of ours) assert.ok(named.includes(skill), skill)
		for (const name of named) assert.ok(exists(name), name)
	})

	it("skill names in our pages and the agents that do backend work exist", () => {
		const agents = ["backend-developer", "code-reviewer", "fullstack-developer"]
		const files = [...ours.flatMap(pages), ...agents.map(name => `.claude/agents/${name}.md`)]
		// Hyphenated names in backticks that are not skills.
		const others = ["fast-check", "drizzle-orm", "backend-developer", "fullstack-developer"]
		for (const file of files) {
			for (const [, name] of read(file).matchAll(/`([a-z]+(?:-[a-z]+)+)`/g)) {
				assert.ok(exists(name) || others.includes(name), `${file}: ${name}`)
			}
		}
	})

	it("agents preload only skills that exist, and the backend one starts with the router", () => {
		const agents = readdirSync(join(root, ".claude/agents"))
		for (const agent of agents) {
			const [, frontmatter] = read(`.claude/agents/${agent}`).split(/^---$/m)
			const listed = /^skills:\n((?: {2}- .+\n)+)/m.exec(frontmatter)?.[1] ?? ""
			const skills = [...listed.matchAll(/- (.+)/g)].map(([, name]) => name)
			if (/^skills:/m.test(frontmatter)) assert.ok(skills.length, `${agent}: unreadable skills`)
			for (const skill of skills) assert.ok(exists(skill), `${agent}: ${skill}`)
			if (agent === "backend-developer.md") assert.deepEqual(skills, [ours[0]])
		}
	})
})
